import { once } from "node:events";
import { createServer, type IncomingMessage } from "node:http";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createDatabase, type Claims } from "./database";
import { buildQuery, ident, orderSql, readCatalog, RestError, type DbFunction } from "./rest";

/** The loopback placeholder the build is made with (as `grading-server.ts`), so no request can leave this machine. */
export const ENDPOINT = "http://127.0.0.1:54321";
/** PostgREST returns at most this many rows a request (`max_rows`), whatever is asked for. */
const MAX_ROWS = 1000;
/** Supabase's edge refuses an address longer than about 16 KB, so a long list of ids fails here too. */
const MAX_URL = 16_000;
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");

/** Stands in for a project's secret key, in the restore test only. */
export const SECRET_KEY = "fixture-secret";

export interface TestUser {
  readonly id: string;
  readonly email: string;
}
const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString("base64url");

export function tokenOf(user: TestUser): string {
  const exp = Math.floor(Date.now() / 1000) + 7200;
  return [encode({ alg: "HS256", typ: "JWT" }), encode({ sub: user.id, email: user.email, exp, role: "authenticated" }), encode({ fixture: true })].join(".");
}

export function sessionCookie(user: TestUser, url: string) {
  const session = { user, access_token: tokenOf(user), refresh_token: "fixture", expires_at: Math.floor(Date.now() / 1000) + 7200 };
  return { url, name: "sb-127-auth-token", value: `base64-${encode(session)}` };
}

function claimsOf(req: IncomingMessage): Claims | null {
  try {
    const claims = JSON.parse(Buffer.from(req.headers.authorization!.replace(/^Bearer /, "").split(".")[1]!, "base64url").toString()) as Claims;
    return claims.sub ? claims : null;
  } catch {
    return null;
  }
}

function functionSql(fn: DbFunction, given: readonly { name: string; type: string }[]): string {
  const call = `public.${ident(fn.name)}(${given.map((a) => `${ident(a.name)} => a.${ident(a.name)}`).join(", ")})`;
  const args = given.length ? `with a as (select * from json_to_record($1::json) as x(${given.map((a) => `${ident(a.name)} ${a.type}`).join(", ")})) ` : "";
  if (fn.returns === "void") return `${args}select ${call}::text v${given.length ? " from a" : ""}`;
  return `${args}select ${fn.returnsSet ? "coalesce(json_agg(to_json(r)), '[]')" : "to_json(r)"} v from ${given.length ? "a, lateral " : ""}${call} r`;
}

/** The app's Supabase on this machine: the real migrations behind its REST, Auth and Storage addresses. */
export interface RealDatabase {
  readonly db: PGlite;
  /** Reads straight from the database, past row-level security, to check what a journey stored. */
  readonly sql: <T>(query: string, args?: unknown[]) => Promise<T[]>;
  /** Requests refused or failed since the last call, for "nothing went wrong behind the page". */
  readonly takeErrors: () => string[];
  /** Fails matching reads until the returned function is called. */
  readonly failReads: (match: (request: string) => boolean) => () => void;
  /** Every address answers as a paused Supabase project does, until the returned function wakes it. */
  readonly sleep: () => () => void;
  readonly close: () => Promise<void>;
}

export async function startDatabase(users: readonly TestUser[]): Promise<RealDatabase> {
  const db = await createDatabase();
  for (const u of users) {
    await db.query("insert into auth.users values ($1, $2)", [u.id, u.email]);
    await db.query("insert into public.allowlist (email) values ($1)", [u.email]);
  }
  const catalog = await readCatalog(db);
  const files = new Map<string, Buffer>();
  let asleep = false;
  const metadata = new Map<string, object>();
  const errors: string[] = [];
  let failing: ((request: string) => boolean) | null = null;

  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, ENDPOINT);
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks);
    const request = `${req.method} ${url.pathname.replace("/rest/v1/", "")}${decodeURIComponent(url.search)}`;
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "*");
    res.setHeader("Access-Control-Expose-Headers", "*");
    const send = (status: number, body?: unknown, headers: Record<string, string> = {}) => {
      const text = body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body);
      if (status >= 400 && status !== 406) errors.push(`${status} ${request.slice(0, 200)} ${text.slice(0, 300)}`);
      res.writeHead(status, { "Content-Type": "application/json", ...headers });
      res.end(req.method === "HEAD" ? undefined : text);
    };
    const as = <T,>(sql: string, args: unknown[] = []) => asUser(db, claimsOf(req), async (tx) => (await tx.query<T>(sql, args)).rows);
    try {
      if (req.method === "OPTIONS") return void res.end();
      if (asleep) return send(540, { message: "Project paused" });
      if (failing?.(request)) return send(500, { code: "XX000", message: "failed on purpose" });
      if (req.url!.length > MAX_URL) return send(414, { message: "Request-URI too large" });

      if (url.pathname === "/auth/v1/user") {
        const me = users.find((u) => u.id === claimsOf(req)?.sub);
        if (me && req.method === "PUT") metadata.set(me.id, { ...metadata.get(me.id), ...(JSON.parse(raw.toString()) as { data?: object }).data });
        return me ? send(200, { ...me, aud: "authenticated", role: "authenticated", app_metadata: { provider: "google" }, user_metadata: metadata.get(me.id) ?? {} }) : send(401, { code: "bad_jwt", message: "invalid" });
      }
      if (url.pathname === "/auth/v1/logout") return send(204);

      const sign = "/storage/v1/object/sign/attachments";
      if (url.pathname.startsWith(sign)) {
        const name = decodeURIComponent(url.pathname.slice(sign.length + 1));
        if (req.method === "GET") {
          res.writeHead(200, { "Content-Type": "image/png" });
          return void res.end(files.get(name) ?? PIXEL);
        }
        if (name) return send(200, { signedURL: `/object/sign/attachments/${name}` });
        const { paths } = JSON.parse(raw.toString()) as { paths: string[] };
        return send(200, paths.map((p) => ({ path: p, signedURL: `/object/sign/attachments/${p}`, error: null })));
      }

      // A file goes in under the bucket's own policies; the restore script's secret key passes them.
      const object = "/storage/v1/object/attachments/";
      if (url.pathname.startsWith(object)) {
        const name = decodeURIComponent(url.pathname.slice(object.length));
        const secret = req.headers.authorization === `Bearer ${SECRET_KEY}`;
        if (req.method === "GET") {
          const seen = await as<{ name: string }>("select name from storage.objects where bucket_id = 'attachments' and name = $1", [name]);
          const file = files.get(name);
          if (!seen.length || !file) return send(400, { statusCode: "404", error: "not_found", message: "Object not found" });
          res.writeHead(200, { "Content-Type": "image/png" });
          return void res.end(file);
        }
        const type = String(req.headers["content-type"]);
        const sent = type.startsWith("multipart/") ? [...(await new Response(raw, { headers: { "Content-Type": type } }).formData()).values()].find((v): v is File => v instanceof File)! : null;
        const bytes = sent ? Buffer.from(await sent.arrayBuffer()) : raw;
        const insert = "insert into storage.objects (bucket_id, name, metadata, owner_id) values ('attachments', $1, $2::jsonb, $3)";
        const row = [name, JSON.stringify({ size: bytes.length, mimetype: sent?.type ?? type }), claimsOf(req)?.sub ?? null];
        if (secret) await db.query(`${insert} on conflict (bucket_id, name) do update set metadata = excluded.metadata`, row);
        else await as(insert, row);
        files.set(name, bytes);
        return send(200, { Key: `attachments/${name}`, Id: name });
      }

      if (url.pathname.startsWith("/rest/v1/rpc/")) {
        const fn = catalog.functions.get(url.pathname.split("/").pop()!);
        if (!fn) return send(404, { code: "PGRST202", message: "no such function" });
        const args = raw.length ? (JSON.parse(raw.toString()) as Record<string, unknown>) : {};
        const given = fn.args.filter((a) => a.name in args);
        const rows = await as<{ v: unknown }>(functionSql(fn, given), given.length ? [JSON.stringify(args)] : []);
        return fn.returns === "void" ? send(204) : send(200, JSON.stringify(rows[0]?.v ?? null));
      }

      if (url.pathname.startsWith("/rest/v1/")) {
        const table = url.pathname.split("/").pop()!;
        const params = [...url.searchParams];
        const one = (req.headers.accept ?? "").includes("vnd.pgrst.object");
        const prefer = String(req.headers.prefer ?? "");
        const answer = (rows: unknown[], headers?: Record<string, string>) =>
          !one ? send(200, rows, headers) : rows.length === 1 ? send(200, rows[0], headers) : send(406, { code: "PGRST116", message: "not one row", details: `The result contains ${rows.length} rows` });
        if (req.method === "GET" || req.method === "HEAD") {
          const q = buildQuery(catalog, table, url.searchParams.get("select") ?? "*", params);
          const from = `from public.${ident(table)} ${q.alias}${q.where.length ? ` where ${q.where.join(" and ")}` : ""}`;
          const total = prefer.includes("count=exact") ? (await as<{ n: number }>(`select count(*)::int n ${from}`))[0]!.n : "*";
          if (req.method === "HEAD") return send(200, undefined, { "Content-Range": `*/${total}` });
          const limit = Math.min(MAX_ROWS, Number(url.searchParams.get("limit") ?? MAX_ROWS)), offset = Number(url.searchParams.get("offset") ?? 0);
          // As text, so a figure keeps every digit the database has, as PostgREST sends it.
          const rows = await as<{ v: string }>(`select coalesce(json_agg(q), '[]')::text v from (select ${q.columns} ${from}${orderSql(q.alias, url.searchParams.getAll("order"))} limit ${limit} offset ${offset}) q`);
          const range = { "Content-Range": `${offset}-*/${total}` };
          return one ? answer(JSON.parse(rows[0]!.v) as unknown[], range) : send(200, rows[0]!.v, range);
        }
        const back = prefer.includes("return=representation");
        const target = `public.${ident(table)}`;
        const record = `json_populate_record(null::${target}, $1::json)`;
        let sql: string, args: unknown[] = [];
        if (req.method === "POST") {
          const rows = [JSON.parse(raw.toString()) as object].flat();
          const columns = [...new Set(rows.flatMap(Object.keys))].map(ident).join(", ");
          sql = `insert into ${target} (${columns}) select ${columns} from json_populate_recordset(null::${target}, $1::json) returning *`;
          args = [JSON.stringify(rows)];
        } else {
          const q = buildQuery(catalog, table, "*", params);
          if (!q.where.length) return send(400, { message: "a change needs a filter" });
          const where = q.where.join(" and ");
          if (req.method === "DELETE") sql = `delete from ${target} ${q.alias} where ${where} returning ${q.alias}.*`;
          else {
            const columns = Object.keys(JSON.parse(raw.toString()) as object);
            sql = `update ${target} ${q.alias} set ${columns.map((c) => `${ident(c)} = x.${ident(c)}`).join(", ")} from ${record} x where ${where} returning ${q.alias}.*`;
            args = [raw.toString()];
          }
        }
        // A plain write needs no read rights, as in PostgREST: ask for rows only when the app does.
        if (!back) {
          await as(sql.replace(/ returning [^)]*$/, ""), args);
          return send(req.method === "POST" ? 201 : 204);
        }
        const rows = await as<{ v: unknown[] }>(`with r as (${sql}) select coalesce(json_agg(r), '[]') v from r`, args);
        return answer(rows[0]!.v);
      }
      return send(404, { message: "not found" });
    } catch (e) {
      const { code = "XX000", detail = null, hint = null, message } = e as RestError & { detail?: string; hint?: string };
      return send(code === "23505" ? 409 : code === "42501" ? 403 : 400, { code, message, details: detail, hint });
    }
  });
  server.listen(Number(new URL(ENDPOINT).port), "127.0.0.1");
  await once(server, "listening");

  return {
    db,
    sql: async <T,>(query: string, args: unknown[] = []) => (await db.query<T>(query, args)).rows,
    takeErrors: () => errors.splice(0),
    failReads: (match) => {
      failing = match;
      return () => (failing = null);
    },
    sleep: () => {
      asleep = true;
      return () => (asleep = false);
    },
    close: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, "close");
      await db.close();
    },
  };
}
