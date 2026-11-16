/**
 * Design fixture month, copied from docs/design/fixtures.md. Used by every /lab screen.
 *
 * Account: FTMO 100k · Challenge (Evaluation), USD, start 2 Nov 2026, initial $100,000,
 * risk 1% = $1,000 per R. R values are net R as given in the doc (not re-costed).
 * "Today" = Thu 19 Nov 2026, 10:48 UK.
 */

import type { AutomaticFailId } from "@chartemis/core";

export type FixtureModel = "SLQ" | "Traditional SMC" | "SMC 2.0";

export interface FixtureTrade {
  /** Open time, UK wall clock, ISO local form. */
  readonly openedAt: string;
  readonly day: string;
  readonly time: string;
  readonly pair: "EUR/USD" | "USD/CAD";
  readonly direction: "Long" | "Short";
  readonly model: FixtureModel;
  readonly setup: string;
  readonly window: string;
  /** Net R, after commission and swap. */
  readonly r: number;
  /** Stars passed out of five; null when unreviewed. */
  readonly stars: number | null;
  readonly failedStars: readonly number[];
  readonly autoFail: AutomaticFailId | null;
  readonly ruleBreak: boolean;
  readonly reviewed: boolean;
}

const trade = (
  day: string,
  time: string,
  pair: FixtureTrade["pair"],
  direction: FixtureTrade["direction"],
  model: FixtureModel,
  setup: string,
  window: string,
  r: number,
  stars: number | null,
  failedStars: readonly number[] = [],
  ruleBreak = false,
  autoFail: AutomaticFailId | null = null,
): FixtureTrade => ({
  openedAt: `2026-11-${day.split(" ")[0]!.padStart(2, "0")}T${time}`,
  day,
  time,
  pair,
  direction,
  model,
  setup,
  window,
  r,
  stars,
  failedStars,
  autoFail,
  ruleBreak,
  reviewed: stars !== null,
});

export const FIXTURE_TRADES: readonly FixtureTrade[] = [
  trade("2 Nov", "07:22", "USD/CAD", "Short", "SLQ", "slq london sweep asia", "7 - 8am", 1.0, 5),
  trade("3 Nov", "13:40", "EUR/USD", "Short", "SLQ", "slq ny sweep london", "1 - 2pm", -1.0, 3, [2, 4], true),
  trade("5 Nov", "08:31", "EUR/USD", "Long", "Traditional SMC", "london sweep asia", "8 - 9am", 2.0, 5),
  trade("6 Nov", "12:47", "USD/CAD", "Long", "Traditional SMC", "ny sweep london", "12 - 1pm", 1.5, 5),
  trade("9 Nov", "08:14", "EUR/USD", "Short", "SLQ", "slq london sweep asia", "8 - 9am", -1.0, 5),
  trade("11 Nov", "14:22", "EUR/USD", "Long", "SLQ", "slq ny sweep london", "2 - 3pm", 0.02, 4, [5]),
  trade("12 Nov", "07:51", "USD/CAD", "Short", "Traditional SMC", "london sweep asia", "7 - 8am", 2.0, 4, [3]),
  trade("13 Nov", "09:05", "EUR/USD", "Short", "SMC 2.0", "smc 2.0 m5 liquidation", "9 - 10am", 1.0, 5),
  trade("16 Nov", "12:36", "EUR/USD", "Long", "SLQ", "slq ny sweep london", "12 - 1pm", -1.0, 4, [2], true, "no-dxy-confirmation"),
  trade("17 Nov", "13:18", "USD/CAD", "Long", "Traditional SMC", "ny sweep london", "1 - 2pm", 2.0, 5),
  trade("18 Nov", "08:20", "EUR/USD", "Long", "SMC 2.0", "smc 2.0 m5 liquidation", "8 - 9am", -1.0, 5),
  trade("19 Nov", "08:42", "EUR/USD", "Short", "SLQ", "slq london sweep asia", "8 - 9am", 1.95, null),
];

/** The "Derived" line of fixtures.md, as stated there. Not computed here. */
export const FIXTURE_SUMMARY = {
  trades: 12,
  netR: 7.47,
  netUsd: 7470,
  wins: 7,
  breakevens: 1,
  losses: 4,
  winRatePct: 58,
  profitFactor: 2.86,
  avgR: 0.62,
  avgWinR: 1.64,
  avgLossR: -1.0,
  ruleBreaks: 2,
  ruleBreakCostR: -2.0,
  starPassRatesPct: [100, 82, 91, 91, 91],
  disciplineScore: 91,
  journalingStreakDays: 13,
} as const;

/** Running total of net R after each trade, from a zero origin, for the cumulative chart. */
export function cumulativeR(trades: readonly FixtureTrade[] = FIXTURE_TRADES) {
  let total = 0;
  const points = trades.map((t) => {
    total = Math.round((total + t.r) * 100) / 100;
    return { day: t.day, r: t.r, cumulative: total };
  });
  return [{ day: "Start", r: 0, cumulative: 0 }, ...points];
}
