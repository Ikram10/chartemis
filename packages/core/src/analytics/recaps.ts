/**
 * Recaps (feature-parity "Recaps", 19 Nov 2026), computed from the trades, never by AI:
 * - a weekly recap is due on the Monday after a Mon–Fri week with 4 or more trades;
 * - a monthly recap is due once the month has ended;
 * - a mistake is **recurring** when seen on 2 or more trades in the period;
 * - **Fix this first** is the period's costliest mistake against that period's clean graded trades,
 *   with its sample sizes; with no clean graded trade the cost can't be measured.
 * The Discipline score needs the stored grades, so the caller adds it.
 */

import { DEFAULT_BREAKEVEN_R } from "../trade/r";
import { reportStats, type ReportStats } from "../stats/period";
import { addDays, mondayOf, monthOf, weekdayOf } from "./dates";
import { groupLines, modelLineOf, type GroupLine } from "./groups";
import { tagReport } from "./tags";
import type { AnalyticsTrade } from "./trade";

export const RECAP_WEEK_MIN_TRADES = 4;
export const RECURRING_MIN_TRADES = 2;

export interface RecapPeriod {
  readonly kind: "weekly" | "monthly";
  /** Monday's day key, or the first of the month. */
  readonly from: string;
  /** Friday's day key, or the last of the month. */
  readonly to: string;
  /** The day the recap is due: the next Monday, or the first of the next month. */
  readonly due: string;
}

const lastOfMonth = (month: string) => addDays(`${nextMonth(month)}-01`, -1);
function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** Recaps due by `today` (a day key in the user's zone), newest first. */
export function dueRecaps(trades: readonly AnalyticsTrade[], today: string): RecapPeriod[] {
  const weeks = new Map<string, number>();
  for (const t of trades) {
    if (weekdayOf(t.day) > 4) continue; // Mon–Fri weeks
    const monday = mondayOf(t.day);
    weeks.set(monday, (weeks.get(monday) ?? 0) + 1);
  }
  const weekly = [...weeks.entries()]
    .filter(([monday, n]) => n >= RECAP_WEEK_MIN_TRADES && addDays(monday, 7) <= today)
    .map(([monday]): RecapPeriod => ({ kind: "weekly", from: monday, to: addDays(monday, 4), due: addDays(monday, 7) }));
  const months = [...new Set(trades.map((t) => monthOf(t.day)))]
    .filter((m) => `${nextMonth(m)}-01` <= today)
    .map((m): RecapPeriod => ({ kind: "monthly", from: `${m}-01`, to: lastOfMonth(m), due: `${nextMonth(m)}-01` }));
  return [...weekly, ...months].sort((a, b) => (a.due === b.due ? (a.kind === "monthly" ? -1 : 1) : a.due < b.due ? 1 : -1));
}

export type FixFirst =
  | { readonly kind: "cost"; readonly value: string; readonly costR: number; readonly trades: number; readonly cleanTrades: number; readonly cleanAvgR: number }
  | {
      readonly kind: "none";
      /** Mistakes that beat the clean trades: shown as they are, never as a gain. */
      readonly outperformed: readonly { readonly value: string; readonly trades: number }[];
      readonly cleanTrades: number;
      readonly cleanAvgR: number | null;
    }
  | { readonly kind: "no-baseline" };

export interface RecapFigures<T extends AnalyticsTrade = AnalyticsTrade> {
  readonly trades: readonly T[];
  readonly stats: ReportStats;
  readonly byModel: readonly GroupLine[];
  readonly bySetup: readonly GroupLine[];
  /** Net R over the rule-break trades that have one; null with none (never 0R). */
  readonly ruleBreaks: { readonly trades: readonly T[]; readonly netR: number | null };
  readonly recurringMistakes: readonly { readonly value: string; readonly trades: number }[];
  readonly fixFirst: FixFirst;
}

export interface RecapOptions<T extends AnalyticsTrade> {
  readonly mistakesCategory: string;
  /** The model line a trade belongs to (null = left out); by default its model, none for a discretionary trade (Q140). */
  readonly modelOf?: (t: T) => string | null;
  /** The setup line a trade belongs to (null = left out). */
  readonly setupOf: (t: T) => string | null;
  readonly breakevenR?: number;
}

/** A recap's figures over the period's trades (already filtered to the period, in close order). */
export function recapFigures<T extends AnalyticsTrade>(trades: readonly T[], options: RecapOptions<T>): RecapFigures<T> {
  const breakevenR = options.breakevenR ?? DEFAULT_BREAKEVEN_R;
  const mistakes = tagReport(trades, options.mistakesCategory, { mistakes: true, breakevenR });
  const costly = mistakes.rows.filter((r) => r.costR !== undefined && r.costR < 0);
  const breaks = trades.filter((t) => t.ruleBreak);
  const fixFirst: FixFirst =
    trades.length && mistakes.cleanTrades === 0
      ? { kind: "no-baseline" }
      : costly.length
        ? // n = the mistake trades the cost was measured on (those with an R).
          { kind: "cost", value: costly[0]!.value, costR: costly[0]!.costR!, trades: costly[0]!.withR, cleanTrades: mistakes.cleanTrades!, cleanAvgR: mistakes.cleanAvgR! }
        : {
            kind: "none",
            outperformed: mistakes.rows.filter((r) => (r.costR ?? 0) > 0).map((r) => ({ value: r.value, trades: r.trades })),
            cleanTrades: mistakes.cleanTrades ?? 0,
            cleanAvgR: mistakes.cleanAvgR ?? null,
          };
  return {
    trades,
    stats: reportStats(trades, breakevenR),
    byModel: groupLines(trades, options.modelOf ?? modelLineOf, breakevenR),
    bySetup: groupLines(trades, options.setupOf, breakevenR),
    ruleBreaks: { trades: breaks, netR: breaks.some((t) => t.r !== null) ? breaks.reduce((a, t) => a + (t.r ?? 0), 0) : null },
    recurringMistakes: mistakes.rows.filter((r) => r.trades >= RECURRING_MIN_TRADES).map((r) => ({ value: r.value, trades: r.trades })),
    fixFirst,
  };
}
