/**
 * Streaks (Ikram, 19 Nov 2026, feature-parity "Streaks"): a breakeven neither extends nor breaks a
 * run, and nor does a trade or a day with no result (no R).
 */

import { DEFAULT_BREAKEVEN_R } from "../trade/r";
import { dayResult, type TradeResult } from "./result";

/** Longest run of `want` results in order. */
export function longestStreak(results: readonly (TradeResult | null)[], want: "win" | "loss"): number {
  let best = 0;
  let run = 0;
  for (const r of results) {
    if (r === "breakeven" || r === null) continue;
    run = r === want ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/**
 * Longest run of winning or losing days over calendar days, oldest first. Each entry holds that
 * day's net R per trade; an empty day (no trades) and a breakeven day are skipped (Q47).
 */
export function longestDayStreak(days: readonly (readonly (number | null)[])[], want: "win" | "loss", breakevenR: number = DEFAULT_BREAKEVEN_R): number {
  return longestStreak(
    days.filter((d) => d.length > 0).map((d) => dayResult(d, breakevenR)),
    want,
  );
}
