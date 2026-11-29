/**
 * Period statistics over closed trades (feature-parity "Metric definitions").
 *
 * Nullable R (CLAUDE.md non-negotiable 2; Phase 4A, approved 26 Nov 2026):
 * - a trade with no R (No stop) counts in the trade count and in every money figure;
 * - it is left out of every R figure and every result-based figure (W/BE/L, win rate, profit
 *   factor, averages, expectancy, streaks), and those figures report how many trades they used.
 * Sums stay unrounded; rounding is for display only (17 Nov 2026).
 */

import { DEFAULT_BREAKEVEN_R } from "../trade/r";
import type { Direction } from "../trade/stop";
import { tradeResult, type TradeResult } from "./result";
import { longestStreak } from "./streaks";

export interface StatTrade {
  /** Net R after commission and swap; null when the trade has no R (No stop). */
  readonly r: number | null;
  /** Trade risk in account currency; null with no R. Gross R = gross ÷ risk. */
  readonly risk: number | null;
  /** Net P&L in account currency. */
  readonly net: number;
  /** Gross P&L in account currency, before commission and swap. */
  readonly gross: number;
  /** Positive cost. */
  readonly commission: number;
  /** Positive charge; a credit is negative. */
  readonly swap: number;
  readonly lots: number;
  /** Gross price move in pips, lot-weighted across exits. */
  readonly pips: number;
  readonly direction: Direction;
  readonly openedAt: Date;
  readonly closedAt: Date;
  /** Planned R (target ÷ stop distance); null with no stop or no target. */
  readonly plannedR?: number | null;
  /** The trade's own account's breakeven threshold; when absent, the function's threshold applies. */
  readonly breakevenR?: number;
}

/** A figure in R, money and pips. R sums only the trades that have an R. */
export interface StatAmount {
  readonly r: number;
  readonly money: number;
  readonly pips: number;
}

export const ZERO_AMOUNT: StatAmount = { r: 0, money: 0, pips: 0 };

/**
 * For sums only: a trade with no R adds nothing to the R sum. Never average these over all trades,
 * which would count a No stop trade as 0R (non-negotiable 2); means use trades with an R.
 */
const netAmount = (t: StatTrade): StatAmount => ({ r: t.r ?? 0, money: t.net, pips: t.pips });
/** For sums only, as `netAmount`. Gross R uses the trade's own risk, so it shares net R's unrounded base. */
const grossAmount = (t: StatTrade): StatAmount => ({ r: t.risk ? t.gross / t.risk : 0, money: t.gross, pips: t.pips });

export function sumAmount(list: readonly StatAmount[]): StatAmount {
  return list.reduce((a, x) => ({ r: a.r + x.r, money: a.money + x.money, pips: a.pips + x.pips }), ZERO_AMOUNT);
}

/** The mean of a list of amounts; null when the list is empty. */
export function meanAmount(list: readonly StatAmount[]): StatAmount | null {
  if (!list.length) return null;
  const s = sumAmount(list);
  return { r: s.r / list.length, money: s.money / list.length, pips: s.pips / list.length };
}

const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export interface PeriodStats {
  readonly trades: number;
  /** Trades with an R: the base of every R and result figure. */
  readonly withR: number;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  /** R sums the trades with an R; money and pips sum every trade. */
  readonly net: StatAmount;
  readonly gross: StatAmount;
  /** Positive. */
  readonly commission: number;
  /** Positive charge. */
  readonly swap: number;
  /** Lots traded. */
  readonly volume: number;
  /** Wins over trades with a result, breakevens counted (fixtures.md: 5 of 12 = 42%); null with none. */
  readonly winRatePct: number | null;
  /** Net R of the wins ÷ |net R of the losses|, breakevens left out; null with no loss. */
  readonly profitFactor: number | null;
}

/** Each trade's result, on its own account's threshold when it carries one. */
export const resultsOf = (trades: readonly Pick<StatTrade, "r" | "breakevenR">[], breakevenR: number = DEFAULT_BREAKEVEN_R): (TradeResult | null)[] =>
  trades.map((t) => tradeResult(t.r, t.breakevenR ?? breakevenR));

/** The result-based figures of a set of trades (W/BE/L, win rate, profit factor, average win and loss in R). */
export interface ResultCounts {
  /** Trades with an R: the base of every R and result figure. */
  readonly withR: number;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  /** Net R of the trades with an R; null with none. */
  readonly netR: number | null;
  /** Net R of the wins (≥ 0) and |net R of the losses| (≥ 0). */
  readonly wonR: number;
  readonly lostR: number;
  /** Wins over trades with a result, breakevens counted; null with none. */
  readonly winRatePct: number | null;
  /** Net R of the wins ÷ |net R of the losses|, breakevens left out; null with no loss. */
  readonly profitFactor: number | null;
  readonly avgWinR: number | null;
  /** Negative. */
  readonly avgLossR: number | null;
}

export function resultCounts(trades: readonly Pick<StatTrade, "r" | "breakevenR">[], breakevenR: number = DEFAULT_BREAKEVEN_R): ResultCounts {
  const results = resultsOf(trades, breakevenR);
  const rs = (want: TradeResult) => trades.flatMap((t, i) => (results[i] === want ? [t.r!] : []));
  const wins = rs("win");
  const losses = rs("loss");
  const withR = results.filter((r) => r !== null).length;
  const wonR = wins.reduce((a, b) => a + b, 0);
  const lostR = Math.abs(losses.reduce((a, b) => a + b, 0));
  return {
    withR,
    wins: wins.length,
    breakevens: rs("breakeven").length,
    losses: losses.length,
    netR: withR ? trades.reduce((s, t) => s + (t.r ?? 0), 0) : null,
    wonR,
    lostR,
    winRatePct: withR ? (wins.length / withR) * 100 : null,
    profitFactor: lostR === 0 ? null : wonR / lostR,
    avgWinR: mean(wins),
    avgLossR: mean(losses),
  };
}

export function periodStats(trades: readonly StatTrade[], breakevenR: number = DEFAULT_BREAKEVEN_R): PeriodStats {
  const c = resultCounts(trades, breakevenR);
  return {
    trades: trades.length,
    withR: c.withR,
    wins: c.wins,
    breakevens: c.breakevens,
    losses: c.losses,
    net: sumAmount(trades.map(netAmount)),
    gross: sumAmount(trades.map(grossAmount)),
    commission: trades.reduce((s, t) => s + t.commission, 0),
    swap: trades.reduce((s, t) => s + t.swap, 0),
    volume: trades.reduce((s, t) => s + t.lots, 0),
    winRatePct: c.winRatePct,
    profitFactor: c.profitFactor,
  };
}

/** Expectancy = sum(net R) ÷ closed trades with an R (Q74); a No stop trade is left out, never 0R. */
export function expectancyR(netRs: readonly (number | null)[]): { readonly value: number | null; readonly trades: number } {
  const known = netRs.filter((r): r is number => r !== null);
  return { value: mean(known), trades: known.length };
}

export interface ReportStats extends PeriodStats {
  readonly avgWin: StatAmount | null;
  /** Negative. */
  readonly avgLoss: StatAmount | null;
  /** Average trade: money and pips over every trade; R over the trades with an R, null with none. */
  readonly avgTrade: { readonly r: number | null; readonly money: number; readonly pips: number } | null;
  readonly expectancyR: number | null;
  readonly expectancyTrades: number;
  /** Average win ÷ |average loss|, in R. */
  readonly avgWinLossRatio: number | null;
  /** Index into the input of the largest win and the largest loss, by R. */
  readonly largestWin: number | null;
  readonly largestLoss: number | null;
  readonly maxConsecutiveWins: number;
  readonly maxConsecutiveLosses: number;
  readonly longs: number;
  readonly shorts: number;
  /** Over longs (shorts) with a result; null with none. */
  readonly longWinRatePct: number | null;
  readonly shortWinRatePct: number | null;
  /** Minutes from open to close. */
  readonly avgHold: { readonly all: number | null; readonly winners: number | null; readonly losers: number | null; readonly breakevens: number | null };
  readonly longestHoldMin: number;
  /** Mean planned R over trades that have one (no stop, no planned R; design-direction §3). */
  readonly avgPlannedR: number | null;
  readonly plannedRTrades: number;
}

const holdMin = (t: StatTrade) => (t.closedAt.getTime() - t.openedAt.getTime()) / 60_000;

/** Every Overview figure for a set of closed trades, in close order. */
export function reportStats(trades: readonly StatTrade[], breakevenR: number = DEFAULT_BREAKEVEN_R): ReportStats {
  const base = periodStats(trades, breakevenR);
  const results = resultsOf(trades, breakevenR);
  const where = (want: TradeResult) => trades.filter((_, i) => results[i] === want);
  const wins = where("win");
  const losses = where("loss");
  const avgWin = meanAmount(wins.map(netAmount));
  const avgLoss = meanAmount(losses.map(netAmount));
  const expectancy = expectancyR(trades.map((t) => t.r));
  const avgTrade = trades.length ? { r: expectancy.value, money: base.net.money / trades.length, pips: base.net.pips / trades.length } : null;
  const indexed = trades.flatMap((t, i) => (t.r === null ? [] : [{ r: t.r, i }]));
  const byR = [...indexed].sort((a, b) => b.r - a.r);
  const winRate = (list: readonly number[]) => {
    const decided = list.filter((i) => results[i] !== null);
    return decided.length ? (decided.filter((i) => results[i] === "win").length / decided.length) * 100 : null;
  };
  const longs = trades.flatMap((t, i) => (t.direction === "long" ? [i] : []));
  const shorts = trades.flatMap((t, i) => (t.direction === "short" ? [i] : []));
  const planned = trades.flatMap((t) => (t.plannedR === null || t.plannedR === undefined ? [] : [t.plannedR]));
  return {
    ...base,
    avgWin,
    avgLoss,
    avgTrade,
    expectancyR: expectancy.value,
    expectancyTrades: expectancy.trades,
    avgWinLossRatio: avgWin && avgLoss && avgLoss.r !== 0 ? avgWin.r / Math.abs(avgLoss.r) : null,
    largestWin: wins.length ? byR[0]!.i : null,
    largestLoss: losses.length ? byR.at(-1)!.i : null,
    maxConsecutiveWins: longestStreak(results, "win"),
    maxConsecutiveLosses: longestStreak(results, "loss"),
    longs: longs.length,
    shorts: shorts.length,
    longWinRatePct: winRate(longs),
    shortWinRatePct: winRate(shorts),
    avgHold: {
      all: mean(trades.map(holdMin)),
      winners: mean(wins.map(holdMin)),
      losers: mean(losses.map(holdMin)),
      breakevens: mean(where("breakeven").map(holdMin)),
    },
    longestHoldMin: Math.max(0, ...trades.map(holdMin)),
    avgPlannedR: mean(planned),
    plannedRTrades: planned.length,
  };
}
