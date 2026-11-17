/**
 * Design fixture month, copied from docs/design/fixtures.md. Used by every /lab screen.
 *
 * Account: FTMO 100k · Challenge (Evaluation), USD, start 2 Nov 2026, initial $100,000,
 * risk 1% = $1,000 per R. R values are net of commission and swap, computed in fixtures.md from
 * each trade's prices, size and costs (Ikram, 17 Nov 2026).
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
  trade("2 Nov", "07:22", "USD/CAD", "Short", "SLQ", "slq london sweep asia", "7 - 8am", 0.93, 4, [5]),
  trade("3 Nov", "13:40", "EUR/USD", "Short", "SLQ", "slq ny sweep london", "1 - 2pm", -1.06, 3, [2, 4], true),
  trade("5 Nov", "08:31", "EUR/USD", "Long", "Traditional SMC", "london sweep asia", "8 - 9am", 1.95, 5),
  trade("6 Nov", "12:47", "USD/CAD", "Long", "Traditional SMC", "ny sweep london", "12 - 1pm", 1.44, 5),
  trade("9 Nov", "08:14", "EUR/USD", "Short", "SLQ", "slq london sweep asia", "8 - 9am", -1.05, 5),
  trade("11 Nov", "14:22", "EUR/USD", "Long", "SLQ", "slq ny sweep london", "2 - 3pm", -0.04, 4, [5]),
  trade("12 Nov", "07:51", "USD/CAD", "Short", "Traditional SMC", "london sweep asia", "7 - 8am", 1.93, 4, [3]),
  trade("13 Nov", "09:05", "EUR/USD", "Short", "SMC 2.0", "smc 2.0 m5 liquidation", "9 - 10am", 0.94, 5),
  trade("16 Nov", "12:36", "EUR/USD", "Long", "SLQ", "slq ny sweep london", "12 - 1pm", -1.05, 4, [2], true, "no-dxy-confirmation"),
  trade("17 Nov", "13:18", "USD/CAD", "Long", "Traditional SMC", "ny sweep london", "1 - 2pm", 1.94, 5),
  trade("18 Nov", "08:20", "EUR/USD", "Long", "SMC 2.0", "smc 2.0 m5 liquidation", "8 - 9am", -1.06, 5),
  trade("19 Nov", "08:42", "EUR/USD", "Short", "SLQ", "slq london sweep asia", "8 - 9am", 1.95, null),
];

/** The "Derived" line of fixtures.md, as stated there. Not computed here. */
export const FIXTURE_SUMMARY = {
  trades: 12,
  netR: 6.82,
  netUsd: 6816.41,
  wins: 7,
  breakevens: 1,
  losses: 4,
  winRatePct: 58,
  profitFactor: 2.63,
  avgR: 0.57,
  avgWinR: 1.58,
  avgLossR: -1.05,
  ruleBreaks: 2,
  ruleBreakCostR: -2.11,
  starPassRatesPct: [100, 82, 91, 91, 82],
  disciplineScore: 89,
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

/** Net R and trade count, for one model or (without a model) the whole month. */
export function rByModel(model?: FixtureModel, trades: readonly FixtureTrade[] = FIXTURE_TRADES) {
  const picked = model ? trades.filter((t) => t.model === model) : trades;
  return { r: Math.round(picked.reduce((sum, t) => sum + t.r, 0) * 100) / 100, trades: picked.length };
}
