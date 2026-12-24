import type { TradeListRow } from "./mapping";

/** A list of like objects as columns, one line per object, with each repeated value that is an object sent once. */
export interface Packed {
  readonly columns: readonly string[];
  readonly shared: readonly unknown[];
  readonly lines: readonly (readonly unknown[])[];
}

/** Trade rows for the browser: a few thousand repeat the same field names, ratings and tag lists. `null` stays null and a missing field stays missing. */
export function packRows(rows: readonly TradeListRow[]): Packed {
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const shared: unknown[] = [];
  const at = new Map<string, number>();
  const cell = (v: unknown): unknown => {
    if (v === undefined) return [];
    if (v === null || typeof v !== "object") return v;
    const key = JSON.stringify(v);
    const known = at.get(key) ?? shared.push(v) - 1;
    at.set(key, known);
    return [known];
  };
  return { columns, shared, lines: rows.map((r) => columns.map((c) => cell(r[c as keyof TradeListRow]))) };
}

export function unpackRows({ columns, shared, lines }: Packed): TradeListRow[] {
  return lines.map((line) => {
    const row: Record<string, unknown> = {};
    line.forEach((v, i) => {
      if (!Array.isArray(v)) row[columns[i]!] = v;
      else if (v.length) row[columns[i]!] = shared[v[0] as number];
    });
    return row as unknown as TradeListRow;
  });
}
