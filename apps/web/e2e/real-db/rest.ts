import type { PGlite } from "@electric-sql/pglite";

/**
 * The part of PostgREST's query language the app uses, turned into SQL: select with embeds, filters,
 * order, limit and count. Anything it doesn't know throws, so a new kind of query fails loudly.
 */
interface ForeignKey {
  readonly child: string;
  readonly parent: string;
  readonly childColumns: readonly string[];
  readonly parentColumns: readonly string[];
}
export interface DbFunction {
  readonly name: string;
  readonly returnsSet: boolean;
  readonly returns: string;
  readonly args: readonly { readonly name: string; readonly type: string }[];
}
export interface Catalog {
  readonly foreignKeys: readonly ForeignKey[];
  readonly functions: ReadonlyMap<string, DbFunction>;
}

export class RestError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

export async function readCatalog(db: PGlite): Promise<Catalog> {
  const columns = (keys: string, table: string) =>
    `(select array_agg(a.attname::text order by k.o) from unnest(c.${keys}) with ordinality k(n, o) join pg_attribute a on a.attrelid = c.${table} and a.attnum = k.n)`;
  const fks = await db.query<{ child: string; parent: string; cc: string[]; pc: string[] }>(
    `select c.conrelid::regclass::text child, c.confrelid::regclass::text parent, ${columns("conkey", "conrelid")} cc, ${columns("confkey", "confrelid")} pc
     from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace`,
  );
  const fns = await db.query<{ name: string; set: boolean; returns: string; names: string[] | null; types: string[] | null }>(
    `select p.proname::text name, p.proretset "set", p.prorettype::regtype::text returns, p.proargnames names,
       (select array_agg(format_type(x, null) order by o) from unnest(p.proargtypes::oid[]) with ordinality u(x, o)) types
     from pg_proc p where p.pronamespace = 'public'::regnamespace`,
  );
  return {
    foreignKeys: fks.rows.map((r) => ({ child: r.child, parent: r.parent, childColumns: r.cc, parentColumns: r.pc })),
    functions: new Map(
      fns.rows.map((r) => [r.name, { name: r.name, returnsSet: r.set, returns: r.returns, args: (r.types ?? []).map((type, i) => ({ name: r.names?.[i] ?? "", type })) }]),
    ),
  };
}

export const ident = (name: string): string => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) throw new RestError("PGRST100", `unknown name ${name}`);
  return `"${name}"`;
};
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;

/** Splits on commas outside brackets and quotes. */
function splitList(text: string): string[] {
  const out: string[] = [];
  let depth = 0, quoted = false, current = "";
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && ch === "(") depth++;
    if (!quoted && ch === ")") depth--;
    if (ch === "," && !quoted && depth === 0) {
      out.push(current);
      current = "";
    } else current += ch;
  }
  if (current) out.push(current);
  return out;
}

/** `snapshot->>risk` → `t1."snapshot"->>'risk'`. */
function columnSql(expr: string, table: string): string {
  const parts = expr.split(/(->>|->)/);
  let sql = `${table}.${ident(parts[0]!)}`;
  for (let i = 1; i < parts.length; i += 2) sql += `${parts[i]}${literal(parts[i + 1]!)}`;
  return sql;
}

const OPERATORS: Readonly<Record<string, string>> = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like", ilike: "ilike", match: "~" };

function condition(column: string, filter: string): string {
  const negated = filter.startsWith("not.");
  const body = negated ? filter.slice(4) : filter;
  const dot = body.indexOf(".");
  const op = body.slice(0, dot), arg = body.slice(dot + 1);
  let sql: string;
  if (op === "in") {
    const values = splitList(arg.slice(1, -1)).map((v) => (v.startsWith('"') ? v.slice(1, -1) : v));
    sql = values.length ? `${column} in (${values.map(literal).join(",")})` : "false";
  } else if (op === "is" && ["null", "true", "false"].includes(arg)) sql = `${column} is ${arg}`;
  // As PostgREST: `*` stands for `%`, and can't be escaped.
  else if (op === "like" || op === "ilike") sql = `${column} ${op} ${literal(arg.replaceAll("*", "%"))}`;
  else if (OPERATORS[op]) sql = `${column} ${OPERATORS[op]} ${literal(arg)}`;
  else throw new RestError("PGRST100", `unknown filter ${filter}`);
  return negated ? `not (${sql})` : sql;
}

function logic(text: string, table: string, join: " and " | " or "): string {
  const parts = splitList(text).map((item) => {
    if (item.startsWith("and(")) return logic(item.slice(4, -1), table, " and ");
    if (item.startsWith("or(")) return logic(item.slice(3, -1), table, " or ");
    const dot = item.indexOf(".");
    return condition(columnSql(item.slice(0, dot), table), item.slice(dot + 1));
  });
  return `(${parts.join(join)})`;
}

const RESERVED = new Set(["select", "order", "limit", "offset", "columns", "on_conflict"]);
export type Params = readonly (readonly [string, string])[];

export interface Query {
  readonly alias: string;
  readonly columns: string;
  readonly where: readonly string[];
}

export function buildQuery(catalog: Catalog, table: string, select: string, params: Params): Query {
  let count = 0;
  const build = (name: string, wanted: string, prefix: string): Query => {
    const t = `t${++count}`;
    const columns: string[] = [], where: string[] = [];
    /** Each embed's rows, for "with none of these" (`trade_reviews=is.null`). */
    const embeds = new Map<string, string>();
    for (const item of splitList(wanted || "*")) {
      const embed = item.match(/^(?:([a-z_0-9]+):)?([a-z_0-9]+)(?:!([a-z_0-9]+))?\((.*)\)$/i);
      if (embed) {
        const [, renamed, other, hint, inner] = embed as unknown as [string, string | undefined, string, string | undefined, string];
        const key = renamed ?? other;
        const up = catalog.foreignKeys.find((f) => f.child === name && f.parent === other);
        const down = up ? undefined : catalog.foreignKeys.find((f) => f.child === other && f.parent === name);
        if (!up && !down) throw new RestError("PGRST200", `no relationship between ${name} and ${other}`);
        const joinOn = (c: string) =>
          up
            ? up.childColumns.map((x, i) => `${c}.${ident(up.parentColumns[i]!)} = ${t}.${ident(x)}`).join(" and ")
            : down!.parentColumns.map((x, i) => `${c}.${ident(down!.childColumns[i]!)} = ${t}.${ident(x)}`).join(" and ");
        if (inner === "count") {
          const c = `t${++count}`;
          columns.push(`(select json_build_array(json_build_object('count', count(*))) from public.${ident(other)} ${c} where ${joinOn(c)}) as ${ident(key)}`);
          continue;
        }
        const child = build(other, inner, `${prefix}${key}.`);
        const body = `select ${child.columns} from public.${ident(other)} ${child.alias} where ${[joinOn(child.alias), ...child.where].join(" and ")}`;
        columns.push(up ? `(select row_to_json(x) from (${body} limit 1) x) as ${ident(key)}` : `(select coalesce(json_agg(x), '[]') from (${body}) x) as ${ident(key)}`);
        embeds.set(key, body);
        if (hint === "inner") where.push(`exists (${body})`);
        continue;
      }
      if (item === "*") {
        columns.push(`${t}.*`);
        continue;
      }
      const renamed = item.match(/^([a-z_0-9]+):(.+)$/i);
      const expr = renamed ? renamed[2]! : item;
      columns.push(`${columnSql(expr, t)} as ${ident(renamed ? renamed[1]! : expr.split(/->>?/).pop()!)}`);
    }
    for (const [key, value] of params) {
      if (RESERVED.has(key) || !key.startsWith(prefix)) continue;
      const column = key.slice(prefix.length);
      if (column.includes(".")) continue;
      const embedded = embeds.get(column);
      if (embedded) {
        if (value !== "is.null" && value !== "not.is.null") throw new RestError("PGRST100", `unknown filter on ${column}: ${value}`);
        where.push(`${value === "is.null" ? "not " : ""}exists (${embedded})`);
        continue;
      }
      if (column === "or" || column === "and") where.push(logic(value.slice(1, -1), t, column === "or" ? " or " : " and "));
      else where.push(condition(columnSql(column, t), value));
    }
    return { alias: t, columns: columns.join(", "), where };
  };
  return build(table, select, "");
}

export function orderSql(alias: string, orders: readonly string[]): string {
  const parts = orders
    .flatMap((o) => o.split(","))
    .map((o) => {
      const [column, ...how] = o.split(".");
      const nulls = how.includes("nullsfirst") ? " nulls first" : how.includes("nullslast") ? " nulls last" : "";
      return `${alias}.${ident(column!)} ${how.includes("desc") ? "desc" : "asc"}${nulls}`;
    });
  return parts.length ? ` order by ${parts.join(", ")}` : "";
}
