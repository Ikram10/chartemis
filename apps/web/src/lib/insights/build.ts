/**
 * Insights on live trades (Phase 5E-ii): stored trades and their legs as core `insightsFor` reads
 * them. Pure, so the lab twin runs the fixture month through the same path.
 *
 * - **History** is every closed live trade on the selected accounts (the analytics dataset, missed,
 *   sample and backtest already left out, Q125), never the filtered view, so an insight doesn't
 *   change with the filters.
 * - **Fills:** each entry leg as it was (so Added to the position counts them), and the exits with
 *   the gross split as the realised drawdown splits it (`realisedTradeOf`). When the legs can't be
 *   read honestly the trade counts as one entry at its open and one exit at its close.
 * - **Near your daily stop** reads the selected accounts' balance before the day's first entry,
 *   added together (Q168 applied, as Q158 does on Reports).
 */
import { insightsFor, type AnalyticsTrade, type Insight, type InsightFill, type InsightTrade } from "@chartemis/core";
import { realisedTradeOf, type LegRow } from "@/lib/analytics/fills";

/** A trade's insight fills from its legs; one entry and one exit when the legs can't be read honestly. */
export function insightFillsOf(t: AnalyticsTrade, legs: readonly LegRow[] | undefined): InsightFill[] {
  const whole: InsightFill[] = [
    { at: t.openedAt, side: "entry", lots: t.lots, gross: null },
    { at: t.closedAt, side: "exit", lots: t.lots, gross: t.gross },
  ];
  if (!legs?.length) return whole;
  const opening = t.direction === "long" ? "buy" : "sell";
  const ordered = [...legs].sort((a, b) => a.at.localeCompare(b.at) || a.sort - b.sort);
  const entries = ordered.filter((l) => l.side === opening);
  const exits = ordered.filter((l) => l.side !== opening);
  const sum = (xs: readonly LegRow[]) => xs.reduce((s, l) => s + l.lots, 0);
  // The legs must cover the position; otherwise the trade counts whole.
  if (!entries.length || !exits.length || Math.abs(sum(entries) - t.lots) > 1e-6 || Math.abs(sum(exits) - t.lots) > 1e-6) return whole;
  // Each exit's gross as the realised drawdown splits it; when that split can't be made honestly (an
  // add after a partial close, offsetting partials), by lots. Every leg stays a fill either way, so
  // Added to the position and Closed in parts still count (rules-auditor D2).
  const split = realisedTradeOf({ direction: t.direction, lots: t.lots, gross: t.gross, commission: t.commission }, legs);
  const grossOf = (i: number) => (split ? split.fills[i + 1]!.gross! : t.gross * (exits[i]!.lots / t.lots));
  return [
    ...entries.map((l) => ({ at: new Date(l.at), side: "entry" as const, lots: l.lots, gross: null })),
    ...exits.map((l, i) => ({ at: new Date(l.at), side: "exit" as const, lots: l.lots, gross: grossOf(i) })),
  ];
}

export interface InsightInput<T extends AnalyticsTrade> {
  /** Every closed live trade on the selected accounts (the history averages read). */
  readonly history: readonly T[];
  /** The trades whose insights are wanted (each its own, and its close day's). */
  readonly trades: readonly T[];
  /** Legs by trade id, for the trades on the wanted days; null when they couldn't be read. */
  readonly legs: ReadonlyMap<string, readonly LegRow[]> | null;
  /** Typed MAE / MFE in R of the stop distance, by trade id. */
  readonly excursions?: ReadonlyMap<string, { readonly mae: number; readonly mfe: number }>;
  readonly dailyStopPct: number | null;
  /** The selected accounts' balance just before an instant; absent with mixed currencies or unread ledgers. */
  readonly balanceBefore?: (at: Date) => number;
  /** Progress's perfect days; absent when Progress couldn't be read. */
  readonly perfectDays?: ReadonlySet<string>;
}

/** The insights of `trades`, from the history, the legs and your settings. */
export function buildInsights<T extends AnalyticsTrade>(input: InsightInput<T>): Insight[] {
  const days = new Set(input.trades.map((t) => t.day));
  const toInsight = (t: T): InsightTrade => ({
    ...t,
    fills: days.has(t.day) ? insightFillsOf(t, input.legs?.get(t.id)) : insightFillsOf(t, undefined),
    excursionR: input.excursions?.get(t.id) ?? null,
  });
  const history = input.history.map(toInsight);
  const byId = new Map(history.map((t) => [t.id, t]));
  const trades = input.trades.map((t) => byId.get(t.id) ?? toInsight(t));
  // The balance before each wanted day's first entry.
  const dayStartBalance = new Map<string, number>();
  if (input.balanceBefore) {
    for (const day of days) {
      const first = history.filter((t) => t.day === day).reduce<Date | null>((min, t) => (!min || t.openedAt < min ? t.openedAt : min), null);
      if (first) dayStartBalance.set(day, input.balanceBefore(first));
    }
  }
  return insightsFor(trades, {
    history,
    dailyStopPct: input.dailyStopPct,
    dayStartBalance,
    ...(input.perfectDays ? { perfectDays: input.perfectDays } : {}),
  });
}

/** Each trade with the keys of its own and its close day's insights, for the Insights filter. */
export function withInsightKeys<T extends AnalyticsTrade>(trades: readonly T[], insights: readonly Insight[]): T[] {
  const own = new Map<string, string[]>();
  const ofDay = new Map<string, string[]>();
  for (const i of insights) {
    if (i.level === "trade" && i.tradeId) own.set(i.tradeId, [...(own.get(i.tradeId) ?? []), i.key]);
    else ofDay.set(i.day, [...(ofDay.get(i.day) ?? []), i.key]);
  }
  return trades.map((t) => ({ ...t, insights: [...(own.get(t.id) ?? []), ...(ofDay.get(t.day) ?? [])] }));
}

/** Insights by close day, the day's own first, then its trades' (a day card's list). */
export function insightsByDay(insights: readonly Insight[]): Record<string, Insight[]> {
  const out: Record<string, Insight[]> = {};
  for (const i of [...insights.filter((x) => x.level === "day"), ...insights.filter((x) => x.level === "trade")]) (out[i.day] ??= []).push(i);
  return out;
}
