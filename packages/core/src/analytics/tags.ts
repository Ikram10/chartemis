/**
 * Tag reports (design-direction §2.8 "Reports ▾ → Tags"; Phase 5, ported from the lab with nullable R).
 *
 * - One row per tag value in the category, with trade count, win rate (over trades with an R), net,
 *   average win and loss, and lots per day traded.
 * - **Mistake cost** (Ikram, 18 Nov 2026; design-direction §4): (average net R of the trades with the
 *   mistake − average net R of the clean graded trades) × the mistake trades with an R. Clean = graded,
 *   no tag in the mistakes category, no rule break and no hard rule missed (Q43: graded only; Q154). With no clean trade there is no baseline,
 *   so no cost. Rows are ranked by cost, never by P&L.
 * - Trades with no tag in the category can be reported under a "none" bucket (e.g. opened outside
 *   every execution window, 4B-ii note).
 * - Ties at a headline spot are counted, never broken silently.
 */

import { DEFAULT_BREAKEVEN_R } from "../trade/r";
import { meanAmount, sumAmount, type StatAmount } from "../stats/period";
import { tradeResult } from "../stats/result";
import { meanR, netOf, tagsIn, type AnalyticsTrade } from "./trade";

export interface TagRowStats<T extends AnalyticsTrade = AnalyticsTrade> {
  readonly value: string;
  /** True for the bucket of trades with no tag in the category. */
  readonly none: boolean;
  readonly trades: number;
  readonly withR: number;
  /** Over trades with an R; null with none. */
  readonly winRatePct: number | null;
  readonly net: StatAmount;
  readonly avgWin: StatAmount | null;
  readonly avgLoss: StatAmount | null;
  /** Lots per day the tag traded. */
  readonly avgDailyVolume: number;
  /** Mistakes only; undefined with no baseline or no trade with an R. */
  readonly costR?: number;
  readonly rows: readonly T[];
}

export interface CrossCell {
  readonly trades: number;
  readonly winRatePct: number | null;
  readonly net: StatAmount;
}

export interface TagReportOptions {
  readonly breakevenR?: number;
  /** Rank by mistake cost against clean graded trades. */
  readonly mistakes?: boolean;
  /** Add a bucket, under this label, for trades with no tag in the category. */
  readonly noneLabel?: string;
  /**
   * The values a trade has in this "category", when they are a field rather than tags (session,
   * execution window: derived, never tagged; 4B-ii note). Defaults to the trade's tags in `category`.
   */
  readonly valuesOf?: (t: AnalyticsTrade) => readonly string[];
}

export interface TagReport<T extends AnalyticsTrade = AnalyticsTrade> {
  readonly category: string;
  readonly rows: readonly TagRowStats<T>[];
  readonly symbols: readonly string[];
  /** cross[tag][symbol] */
  readonly cross: Readonly<Record<string, Readonly<Record<string, CrossCell>>>>;
  readonly headline: {
    readonly best: TagRowStats<T>;
    readonly least: TagRowStats<T>;
    readonly mostActive: TagRowStats<T>;
    readonly bestWinRate: TagRowStats<T>;
    readonly ties: { readonly best: number; readonly least: number; readonly mostActive: number; readonly bestWinRate: number };
  } | null;
  /** Mistakes only: average net R of the clean graded trades, and how many there are. */
  readonly cleanAvgR?: number;
  readonly cleanTrades?: number;
}

function rowStats<T extends AnalyticsTrade>(value: string, none: boolean, rows: readonly T[], breakevenR: number): TagRowStats<T> {
  const results = rows.map((t) => tradeResult(t.r, t.breakevenR ?? breakevenR));
  const wins = rows.filter((_, i) => results[i] === "win");
  const losses = rows.filter((_, i) => results[i] === "loss");
  const withR = results.filter((r) => r !== null).length;
  const days = new Set(rows.map((t) => t.day)).size;
  return {
    value,
    none,
    trades: rows.length,
    withR,
    winRatePct: withR ? (wins.length / withR) * 100 : null,
    net: sumAmount(rows.map(netOf)),
    avgWin: meanAmount(wins.map(netOf)),
    avgLoss: meanAmount(losses.map(netOf)),
    avgDailyVolume: days ? rows.reduce((s, t) => s + t.lots, 0) / days : 0,
    rows,
  };
}

export function tagReport<T extends AnalyticsTrade>(trades: readonly T[], category: string, options: TagReportOptions = {}): TagReport<T> {
  const breakevenR = options.breakevenR ?? DEFAULT_BREAKEVEN_R;
  const valuesOf = options.valuesOf ?? ((t: AnalyticsTrade) => tagsIn(t, category));
  const values = [...new Set(trades.flatMap((t) => valuesOf(t)))];
  let rows = values.map((v) => rowStats(v, false, trades.filter((t) => valuesOf(t).includes(v)), breakevenR));
  if (options.noneLabel !== undefined) {
    const untagged = trades.filter((t) => valuesOf(t).length === 0);
    if (untagged.length) rows.push(rowStats(options.noneLabel, true, untagged, breakevenR));
  }
  const symbols = [...new Set(trades.map((t) => t.symbol))].sort();

  let cleanAvgR: number | undefined;
  let cleanTrades: number | undefined;
  if (options.mistakes) {
    // Q154 (Ikram, 29 Nov 2026): clean = graded, no Mistakes tag and no rule break. Mistake-free
    // discretionary trades stay in; the Discretionary filter removes them before this runs.
    // A missed hard rule is never clean, even on a discretionary trade, whose verdict is
    // "Discretionary", not "Rule break" (Ikram, 29 Nov 2026).
    const clean = trades.filter((t) => t.graded && !t.ruleBreak && !t.hardRuleMissed && valuesOf(t).length === 0 && t.r !== null);
    cleanTrades = clean.length;
    cleanAvgR = meanR(clean) ?? undefined;
    if (cleanAvgR !== undefined) {
      const base = cleanAvgR;
      rows = rows.map((row) => {
        if (row.none || !row.withR) return row;
        const cost = row.net.r - base * row.withR;
        // Floating-point noise on equal averages is no cost.
        return { ...row, costR: Math.abs(cost) < 1e-9 ? 0 : cost };
      });
    }
    rows = [...rows].sort((a, b) => (a.costR ?? Infinity) - (b.costR ?? Infinity));
  } else {
    rows = [...rows].sort((a, b) => b.net.r - a.net.r);
  }

  const cross: Record<string, Record<string, CrossCell>> = {};
  for (const row of rows) {
    cross[row.value] = {};
    for (const symbol of symbols) {
      const t = row.rows.filter((x) => x.symbol === symbol);
      const decided = t.map((x) => tradeResult(x.r, x.breakevenR ?? breakevenR)).filter((r) => r !== null);
      cross[row.value]![symbol] = {
        trades: t.length,
        winRatePct: decided.length ? (decided.filter((r) => r === "win").length / decided.length) * 100 : null,
        net: sumAmount(t.map(netOf)),
      };
    }
  }

  const tagged = rows.filter((r) => !r.none);
  const byNet = [...tagged].sort((a, b) => b.net.r - a.net.r);
  const rate = (r: TagRowStats<T>) => r.winRatePct ?? -1;
  const headline = tagged.length
    ? {
        best: byNet[0]!,
        least: byNet.at(-1)!,
        mostActive: [...tagged].sort((a, b) => b.trades - a.trades || b.net.r - a.net.r)[0]!,
        bestWinRate: [...tagged].sort((a, b) => rate(b) - rate(a) || b.trades - a.trades)[0]!,
        ties: {
          // Unrounded sums: equal within floating-point noise is a tie.
          best: tagged.filter((x) => Math.abs(x.net.r - byNet[0]!.net.r) < 1e-9).length,
          least: tagged.filter((x) => Math.abs(x.net.r - byNet.at(-1)!.net.r) < 1e-9).length,
          mostActive: tagged.filter((x) => x.trades === Math.max(...tagged.map((y) => y.trades))).length,
          bestWinRate: tagged.filter((x) => rate(x) === Math.max(...tagged.map(rate))).length,
        },
      }
    : null;

  return { category, rows, symbols, cross, headline, cleanAvgR, cleanTrades };
}
