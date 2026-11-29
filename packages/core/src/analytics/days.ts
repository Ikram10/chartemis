/**
 * Day stats and period series (feature-parity "Metric definitions"; Phase 5, ported from the lab's
 * `reports-data.ts`, now with nullable R).
 *
 * - A day's result is decided on its summed net R, breakeven within ±threshold R (Q46). A day whose
 *   trades all lack R has no result: it is left out of every result figure and skipped by day
 *   streaks, never counted as 0R.
 * - Day streaks run over calendar days; a breakeven day or a day with no trades neither extends nor
 *   breaks them (19 Nov 2026).
 */

import { DEFAULT_BREAKEVEN_R } from "../trade/r";
import { reportStats, sumAmount, ZERO_AMOUNT, type StatAmount } from "../stats/period";
import { dayResult, type TradeResult } from "../stats/result";
import { longestDayStreak } from "../stats/streaks";
import { daysBetween, mondayOf, monthOf } from "./dates";
import { netOf, type AnalyticsTrade } from "./trade";

export interface TradeDay<T extends AnalyticsTrade = AnalyticsTrade> {
  readonly day: string;
  readonly trades: readonly T[];
  /** R sums the trades with an R; money and pips sum every trade. */
  readonly net: StatAmount;
  /** Trades with an R. */
  readonly withR: number;
  readonly result: TradeResult | null;
  readonly volume: number;
}

/** The trading days (days with at least one closed trade), oldest first. */
export function tradeDays<T extends AnalyticsTrade>(trades: readonly T[], breakevenR: number = DEFAULT_BREAKEVEN_R): TradeDay<T>[] {
  const byDay = new Map<string, T[]>();
  for (const t of trades) byDay.set(t.day, [...(byDay.get(t.day) ?? []), t]);
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, list]) => ({
      day,
      trades: list,
      net: sumAmount(list.map(netOf)),
      withR: list.filter((t) => t.r !== null).length,
      result: dayResult(list.map((t) => t.r), breakevenR),
      volume: list.reduce((s, t) => s + t.lots, 0),
    }));
}

/** Calendar days from the first to the last trading day, each with its trades' net R (empty = no trades). */
export function calendarDayRs(days: readonly TradeDay[]): (number | null)[][] {
  if (!days.length) return [];
  const by = new Map(days.map((d) => [d.day, d.trades.map((t) => t.r)]));
  return daysBetween(days[0]!.day, days.at(-1)!.day).map((k) => by.get(k) ?? []);
}

/** A day amount: money and pips over every day; R over the days that have one (null with none). */
export interface DayAmount {
  readonly r: number | null;
  readonly money: number;
  readonly pips: number;
}

function meanDay(days: readonly TradeDay[]): DayAmount | null {
  if (!days.length) return null;
  const withR = days.filter((d) => d.withR > 0);
  return {
    r: withR.length ? withR.reduce((s, d) => s + d.net.r, 0) / withR.length : null,
    money: days.reduce((s, d) => s + d.net.money, 0) / days.length,
    pips: days.reduce((s, d) => s + d.net.pips, 0) / days.length,
  };
}

export interface DayStats {
  readonly tradingDays: number;
  /** Trading days with a result (at least one trade with an R): the base of the day win rate. */
  readonly daysWithResult: number;
  readonly winningDays: number;
  readonly losingDays: number;
  readonly breakevenDays: number;
  /** Over days with a result; null with none. */
  readonly dayWinRatePct: number | null;
  readonly maxConsecutiveWinningDays: number;
  readonly maxConsecutiveLosingDays: number;
  readonly avgDay: DayAmount | null;
  readonly avgWinningDay: DayAmount | null;
  readonly avgLosingDay: DayAmount | null;
  /** By net R among days with a result (by money when no day has one). */
  readonly bestDay: { readonly day: string; readonly net: StatAmount } | null;
  readonly worstDay: { readonly day: string; readonly net: StatAmount } | null;
  /** Lots per trading day; null with none. */
  readonly avgDailyVolume: number | null;
}

export function dayStats(trades: readonly AnalyticsTrade[], breakevenR: number = DEFAULT_BREAKEVEN_R): DayStats {
  const days = tradeDays(trades, breakevenR);
  const by = (want: TradeResult) => days.filter((d) => d.result === want);
  const won = by("win");
  const lost = by("loss");
  const decided = days.filter((d) => d.result !== null);
  const calendar = calendarDayRs(days);
  const ranked = decided.length ? [...decided].sort((a, b) => b.net.r - a.net.r) : [...days].sort((a, b) => b.net.money - a.net.money);
  const pick = (d: TradeDay | undefined) => (d ? { day: d.day, net: d.net } : null);
  return {
    tradingDays: days.length,
    daysWithResult: decided.length,
    winningDays: won.length,
    losingDays: lost.length,
    breakevenDays: by("breakeven").length,
    dayWinRatePct: decided.length ? (won.length / decided.length) * 100 : null,
    maxConsecutiveWinningDays: longestDayStreak(calendar, "win", breakevenR),
    maxConsecutiveLosingDays: longestDayStreak(calendar, "loss", breakevenR),
    avgDay: meanDay(days),
    avgWinningDay: meanDay(won),
    avgLosingDay: meanDay(lost),
    bestDay: pick(ranked[0]),
    worstDay: pick(ranked.at(-1)),
    avgDailyVolume: days.length ? days.reduce((s, d) => s + d.volume, 0) / days.length : null,
  };
}

/* ------------------------------------------------------------------ Series ------------------------------------------------------------------ */

export type Grouping = "day" | "week" | "month";

export interface PerformancePoint<T extends AnalyticsTrade = AnalyticsTrade> {
  /** The day key, the Monday's day key, or `YYYY-MM`. */
  readonly key: string;
  readonly trades: readonly T[];
  readonly net: StatAmount;
  readonly cumulative: StatAmount;
  readonly winRatePct: number | null;
  readonly profitFactor: number | null;
  readonly expectancy: number | null;
  readonly expectancyTrades: number;
  readonly avgWinLoss: number | null;
}

export const groupKeyOf = (day: string, grouping: Grouping) => (grouping === "day" ? day : grouping === "week" ? mondayOf(day) : monthOf(day));

/** One point per day, Monday week or month that has trades, oldest first. Trades in close order. */
export function performanceSeries<T extends AnalyticsTrade>(trades: readonly T[], grouping: Grouping, breakevenR: number = DEFAULT_BREAKEVEN_R): PerformancePoint<T>[] {
  const groups = new Map<string, T[]>();
  for (const t of trades) {
    const key = groupKeyOf(t.day, grouping);
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  let cum: StatAmount = ZERO_AMOUNT;
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, list]) => {
      const s = reportStats(list, breakevenR);
      cum = sumAmount([cum, s.net]);
      return {
        key,
        trades: list,
        net: s.net,
        cumulative: cum,
        winRatePct: s.winRatePct,
        profitFactor: s.profitFactor,
        expectancy: s.expectancyR,
        expectancyTrades: s.expectancyTrades,
        avgWinLoss: s.avgWinLossRatio,
      };
    });
}
