import { pairLabel } from "@/lib/format";
import { VERDICT_LABELS } from "@chartemis/core";
import type { TradeListRow } from "./mapping";

/**
 * Your trades and their grades as CSV (V1.1 P1-12, F13): your data leaves with you. Built in the
 * browser from the rows the table shows (its filters and dates), so nothing new is read.
 *
 * - Times are in your zone, written `YYYY-MM-DD HH:MM:SS`, with the zone in the header.
 * - Money is in each trade's account currency (a column says which); never added across currencies.
 * - In privacy mode the money and size columns are left out, as the screen hides them (Q49).
 * - R is net of costs; a trade with no R has an empty R cell and its reason, never 0.
 * - The verdict and A+ are the stored ones (non-negotiable 3); the score is sections or rules passed.
 * - RFC 4180 quoting, CRLF lines, and text cells that start with = + - @ are prefixed with ' so a
 *   spreadsheet never runs them as formulas.
 */

const R_STATUS: Readonly<Record<TradeListRow["rStatus"], string>> = {
  ok: "",
  "no-stop": "No stop",
  "invalid-stop": "Stop on the wrong side",
  "no-pip-value": "Needs a pip value",
  missed: "Missed trade",
};

const RESULT: Readonly<Record<NonNullable<TradeListRow["result"]>, string>> = { win: "Win", breakeven: "Breakeven", loss: "Loss" };

/** One CSV field: quoted when it holds a comma, quote or line break; text that looks like a formula is defused. */
export function csvField(value: string | number | null | undefined, text = false): string {
  if (value === null || value === undefined) return "";
  let s = typeof value === "number" ? (Number.isFinite(value) ? String(value) : "") : value;
  if (text && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const round = (n: number | null, dp: number) => (n === null ? null : Math.round(n * 10 ** dp) / 10 ** dp);

export function tradesCsv(
  rows: readonly TradeListRow[],
  { timeZone, currencyOf, privacy }: { timeZone: string; currencyOf: Readonly<Record<string, string>>; privacy: boolean },
): string {
  const at = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const time = (iso: string | null) => {
    if (!iso) return null;
    const p = Object.fromEntries(at.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
  };
  // V1.2 P0-2: each row names its unit and step, since a mix of lots and contracts is never one column of the same thing.
  const money = privacy ? [] : ["Currency", "Size", "Unit", "Gross", "Commission", "Swap", "Net"];
  const header = [`Opened (${timeZone})`, `Closed (${timeZone})`, "Pair", "Side", "Type", "Model", "Discretionary", "Window", "Entry", "Stop", ...money, "Net R", "No R because", "Gross pips / points", "Step", "Result", "Graded", "Verdict", "Score", "A+", "Trade id"];
  const lines = [header.map((h) => csvField(h)).join(",")];
  for (const t of rows) {
    const s = t.rating?.stored;
    const cells: string[] = [
      csvField(time(t.openedAt)),
      csvField(time(t.closedAt)),
      csvField(pairLabel(t.symbol), true),
      csvField(t.direction === "long" ? "Long" : "Short"),
      csvField(t.tradeType === "live" ? "Live" : t.tradeType === "missed" ? "Missed" : "Sample"),
      csvField(t.modelName, true),
      csvField(t.discretionary ? "Yes" : "No"),
      csvField(t.window, true),
      csvField(t.entry),
      csvField(t.stop),
      ...(privacy
        ? []
        : [csvField(currencyOf[t.accountId] ?? ""), csvField(t.lots), csvField(t.sizeUnit ?? "lot"), csvField(round(t.gross, 2)), csvField(round(t.commission, 2)), csvField(round(t.swap, 2)), csvField(round(t.net, 2))]),
      csvField(round(t.r, 4)),
      csvField(t.r === null ? R_STATUS[t.rStatus] : ""),
      csvField(round(t.pips, 1)),
      csvField(t.stepName ?? "pip"),
      csvField(t.result ? RESULT[t.result] : null),
      csvField(t.graded ? "Yes" : "No"),
      csvField(s ? VERDICT_LABELS[s.verdict] : null),
      csvField(s ? `${s.passed} of ${s.total}` : null),
      csvField(s ? (s.aPlus ? "Yes" : "No") : null),
      csvField(t.id),
    ];
    lines.push(cells.join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

/** `chartemis-trades-2026-12-05.csv`, dated in your zone. */
export const csvFileName = (now: Date, timeZone: string) => `chartemis-trades-${new Intl.DateTimeFormat("en-CA", { timeZone }).format(now)}.csv`;
