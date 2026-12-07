/**
 * The quick-entry row's price reading (V1.2 P1), apart from the component so it is tested on its own:
 * a typed price, a short one completed from the last entry, and the checks for a likely typo.
 */

/** A price as typed: a comma reads as a decimal point; anything else that isn't a number is "bad". */
export const readPrice = (s: string): number | null | "bad" => {
  const t = s.trim().replace(",", ".");
  if (t === "") return null;
  const v = Number(t);
  return Number.isFinite(v) && v > 0 ? v : "bad";
};

/**
 * A price typed as digits only, no more of them than `prefix` has decimals, is completed from it,
 * keeping its point: "620" after 1.08425 → "1.08620". Anything longer reads as a whole price and is
 * kept as typed (39100 after 39012.0 stays 39100; rules-auditor, V1.2 P1).
 */
export function completePrice(typed: string, prefix: string | null): string {
  const t = typed.trim();
  if (!prefix || !/^\d+$/.test(t)) return typed;
  const digits = prefix.replace(".", "");
  const decimals = prefix.includes(".") ? prefix.length - prefix.indexOf(".") - 1 : 0;
  if (!/^\d+$/.test(digits) || t.length > decimals) return typed;
  const full = digits.slice(0, digits.length - t.length) + t;
  const dot = prefix.indexOf(".");
  return dot < 0 ? full : `${full.slice(0, dot)}.${full.slice(dot)}`;
}

/** The row's four prices, as typed or as read. */
export type PriceRow = { readonly entry: string; readonly stop: string; readonly target: string; readonly exit: string };

export const PRICE_FIELDS = ["entry", "stop", "target", "exit"] as const;
const FIELD_NAME: Record<(typeof PRICE_FIELDS)[number], string> = { entry: "Entry", stop: "Stop", target: "Target", exit: "Exit" };

/**
 * Prices that look like a typo (ux-review V1.2 P1, the blocker): a short price completed to more than
 * 1% from the last entry, an entry more than 3% from the last entry, or a stop, target or exit more than
 * 5% from entry. Save asks once before keeping them; pressing it again saves.
 */
export function typoChecks(shown: PriceRow, row: PriceRow, prefix: string | null): { readonly field: (typeof PRICE_FIELDS)[number]; readonly text: string }[] {
  const out: { field: (typeof PRICE_FIELDS)[number]; text: string }[] = [];
  const last = prefix ? Number(prefix) : Number.NaN;
  const off = (a: number, b: number) => Math.abs(a - b) / b;
  const pct = (a: number, b: number) => `${(off(a, b) * 100).toLocaleString("en-GB", { maximumFractionDigits: 1 })}%`;
  for (const k of PRICE_FIELDS) {
    const v = readPrice(row[k]);
    if (typeof v !== "number" || !Number.isFinite(last) || last <= 0) continue;
    if (shown[k].trim() !== row[k].trim() && off(v, last) > 0.01) out.push({ field: k, text: `${FIELD_NAME[k]} reads as ${row[k]}, completed from your last entry ${prefix}: ${pct(v, last)} away.` });
    else if (k === "entry" && off(v, last) > 0.03) out.push({ field: k, text: `Entry ${row[k]} is ${pct(v, last)} from your last entry ${prefix}.` });
  }
  const entry = readPrice(row.entry);
  if (typeof entry === "number") {
    for (const k of ["stop", "target", "exit"] as const) {
      const v = readPrice(row[k]);
      if (typeof v === "number" && off(v, entry) > 0.05 && !out.some((x) => x.field === k)) out.push({ field: k, text: `${FIELD_NAME[k]} is ${pct(v, entry)} from entry.` });
    }
  }
  return out;
}
