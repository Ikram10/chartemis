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

/** The fewest earlier trades on a pair before its usual stop replaces the 5% stop check (V1.2 P2). */
export const USUAL_STOP_MIN_TRADES = 5;
/** A stop over 3× or under ⅓ of the usual distance is asked about. */
export const USUAL_STOP_FACTOR = 3;

/**
 * The usual stop on a pair: the median distance from entry to stop over the session's earlier trades
 * with a stop (any order), in price. Null under 5 such trades, or when the median is not above 0.
 */
export function usualStopDistance(distances: readonly number[]): number | null {
  const d = distances.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (d.length < USUAL_STOP_MIN_TRADES) return null;
  const mid = Math.floor(d.length / 2);
  return d.length % 2 ? d[mid]! : (d[mid - 1]! + d[mid]!) / 2;
}

/** Each symbol's stop distances from rows of the session's trades; a row with no stop or entry is skipped. */
export function stopDistancesBySymbol(rows: readonly { symbol: string; entry: number | null; stop: number | null }[]): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const r of rows) {
    if (r.entry === null || r.stop === null) continue;
    const d = Math.abs(r.entry - r.stop);
    if (!Number.isFinite(d) || d <= 0) continue;
    (out[r.symbol] ??= []).push(d);
  }
  return out;
}

/** The pair's usual stop, for the stop-size check: its distance in price, and how to say it. */
export interface UsualStop {
  readonly distance: number;
  /** Price per step (pip, tick, point), and the plural word, e.g. 0.0001 and "pips". */
  readonly stepSize: number;
  readonly steps: string;
  readonly label: string;
}

/**
 * Prices that look like a typo (ux-review V1.2 P1, the blocker): a short price completed to more than
 * 1% from the last entry, an entry more than 3% from the last entry, or a stop, target or exit more than
 * 5% from entry. Once the pair has 5 earlier stops in the session, the stop is instead checked against
 * their median distance: over 3× or under ⅓ of it is asked about, and 5% stays a floor while that
 * median is inside 5% of entry (V1.2 P2). Save asks once before
 * keeping them; pressing it again saves.
 */
export function typoChecks(shown: PriceRow, row: PriceRow, prefix: string | null, usual?: UsualStop | null): { readonly field: (typeof PRICE_FIELDS)[number]; readonly text: string }[] {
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
      if (typeof v !== "number" || out.some((x) => x.field === k)) continue;
      // With 5 earlier stops on the pair, the stop is checked against their median, not 5% (V1.2 P2).
      if (k === "stop" && usual && usual.distance > 0) {
        const ratio = Math.abs(v - entry) / usual.distance;
        // Exactly 3× or ⅓ passes, despite float error in the price differences.
        if (ratio > USUAL_STOP_FACTOR + 1e-9 || ratio < 1 / USUAL_STOP_FACTOR - 1e-9) {
          const times = ratio.toLocaleString("en-GB", { maximumFractionDigits: ratio < 1 ? 2 : 1 });
          const steps = (usual.distance / usual.stepSize).toLocaleString("en-GB", { maximumFractionDigits: 1 });
          out.push({ field: k, text: `Stop is ${times}× your usual ${steps} ${usual.steps} on ${usual.label}.` });
        } else if (off(v, entry) > 0.05 && usual.distance / entry <= 0.05) {
          // The 5% net stays a floor while your usual stop is inside it (rules-auditor V1.2 P2).
          out.push({ field: k, text: `${FIELD_NAME[k]} is ${pct(v, entry)} from entry.` });
        }
      } else if (off(v, entry) > 0.05) out.push({ field: k, text: `${FIELD_NAME[k]} is ${pct(v, entry)} from entry.` });
    }
  }
  return out;
}
