/**
 * Grouped figures: by model, by any key (recap lines), and Compare groups (Phase 5, ported from the
 * lab with nullable R).
 */

import { DEFAULT_BREAKEVEN_R } from "../trade/r";
import { reportStats, sumAmount, ZERO_AMOUNT, type ReportStats, type StatAmount } from "../stats/period";
import { tradeResult } from "../stats/result";
import { meanR, netOf, type AnalyticsTrade } from "./trade";

export interface ModelLine<T extends AnalyticsTrade = AnalyticsTrade> {
  /** Null for trades with no model. */
  readonly model: string | null;
  readonly trades: readonly T[];
  readonly net: StatAmount;
}

/** The model a trade counts under in model figures: none for a discretionary trade (Q140, Q101 "shown apart"). */
export const modelLineOf = (t: AnalyticsTrade): string | null => (t.discretionary ? null : t.model);

/** Net by model, in order of first appearance. Discretionary trades are left out (Q140). */
export function byModel<T extends AnalyticsTrade>(trades: readonly T[]): ModelLine<T>[] {
  const counted = trades.filter((t) => !t.discretionary);
  const models = [...new Set(counted.map((t) => t.model))];
  return models.map((model) => {
    const list = counted.filter((t) => t.model === model);
    return { model, trades: list, net: sumAmount(list.map(netOf)) };
  });
}

export interface GroupLine {
  readonly name: string;
  readonly trades: number;
  readonly withR: number;
  /** Over trades with an R; null with none. */
  readonly winRatePct: number | null;
  /** Mean net R over trades with an R; null with none. */
  readonly avgR: number | null;
}

/** Lines by key (a trade with a null key is left out), most trades first, then best average R. */
export function groupLines<T extends AnalyticsTrade>(trades: readonly T[], key: (t: T) => string | null, breakevenR: number = DEFAULT_BREAKEVEN_R): GroupLine[] {
  const names = [...new Set(trades.map(key).filter((k): k is string => k !== null))];
  return names
    .map((name) => {
      const list = trades.filter((t) => key(t) === name);
      const decided = list.map((t) => tradeResult(t.r, t.breakevenR ?? breakevenR)).filter((r) => r !== null);
      return {
        name,
        trades: list.length,
        withR: decided.length,
        winRatePct: decided.length ? (decided.filter((r) => r === "win").length / decided.length) * 100 : null,
        avgR: meanR(list),
      };
    })
    .sort((x, y) => y.trades - x.trades || (y.avgR ?? -Infinity) - (x.avgR ?? -Infinity));
}

/** Deepest peak-to-trough fall of the trades' cumulative net R from zero (≤ 0); trades with no R are skipped. */
export function deepestFallR(trades: readonly AnalyticsTrade[]): number {
  let cum = 0;
  let peak = 0;
  let worst = 0;
  for (const t of trades) {
    if (t.r === null) continue;
    cum += t.r;
    peak = Math.max(peak, cum);
    worst = Math.min(worst, cum - peak);
  }
  return worst;
}

export interface CompareSide<T extends AnalyticsTrade = AnalyticsTrade> {
  readonly label: string;
  readonly trades: readonly T[];
  readonly stats: ReportStats;
  /** Deepest fall of the group's own cumulative net R (Ikram, 19 Nov 2026): no balance, no %. */
  readonly deepestFallR: number;
  /** Cumulative net after each trade, from zero. */
  readonly cumulative: readonly { readonly day: string; readonly cum: StatAmount }[];
}

/** One Compare group: the trades already filtered, in close order. */
export function compareSide<T extends AnalyticsTrade>(label: string, trades: readonly T[], breakevenR: number = DEFAULT_BREAKEVEN_R): CompareSide<T> {
  let cum: StatAmount = ZERO_AMOUNT;
  return {
    label,
    trades,
    stats: reportStats(trades, breakevenR),
    deepestFallR: deepestFallR(trades),
    cumulative: trades.map((t) => {
      cum = sumAmount([cum, netOf(t)]);
      return { day: t.day, cum };
    }),
  };
}
