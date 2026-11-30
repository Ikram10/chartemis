/**
 * Compare (Phase 5D, design-direction §2.8 "Compare"): two groups of trades, each picked with the
 * filter categories and its own date range, side by side. Pure, so the lab and the app share it.
 *
 * - Each group lives in the URL under its own prefix (`a.symbol=EUR/USD`, `b.range=last-month`), so
 *   a comparison can be shared and Back works. Without the prefix the params read exactly as the
 *   header's filters do (`filterFromParams`, `dateRangeFromParams`).
 * - A group is not an account: its fall is its own cumulative net R from zero, with no balance or %
 *   (Ikram, 19 Nov 2026).
 */
import { compareSide, filterTrades, reportStats, type AnalyticsTrade, type TradeFilter } from "@chartemis/core";
import { dayLabel } from "@/lib/dashboard/figures";
import { chipLabel, dateRangeFromParams, FILTER_PARAMS, keysFromParams, type DateRange, type ParamsInput, type SpecCategory } from "@/lib/analytics/filter-params";
import type { RepAmount } from "./figures";

export type CompareGroupId = "a" | "b";
export const COMPARE_GROUPS: readonly CompareGroupId[] = ["a", "b"];
/** The params one group may carry: its filters and its date range. */
export const GROUP_PARAMS: readonly string[] = [...FILTER_PARAMS, "range", "from", "to"];

function toSearch(input: ParamsInput): URLSearchParams {
  if (input instanceof URLSearchParams) return input;
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined) continue;
    for (const x of typeof v === "string" ? [v] : v) out.append(k, x);
  }
  return out;
}

/** One group's params, unprefixed (`a.symbol` → `symbol`); anything else is dropped. */
export function groupParams(input: ParamsInput, group: CompareGroupId): URLSearchParams {
  const p = toSearch(input);
  const out = new URLSearchParams();
  for (const name of GROUP_PARAMS) for (const v of p.getAll(`${group}.${name}`)) out.append(name, v);
  return out;
}

/** The URL with one group's params replaced (given unprefixed); other params are kept. */
export function withGroupParams(current: ParamsInput, group: CompareGroupId, params: ParamsInput): URLSearchParams {
  const out = new URLSearchParams(toSearch(current));
  for (const name of GROUP_PARAMS) out.delete(`${group}.${name}`);
  const p = toSearch(params);
  for (const name of GROUP_PARAMS) for (const v of p.getAll(name)) out.append(`${group}.${name}`, v);
  return out;
}

/** The URL with neither group. */
export function withoutGroups(current: ParamsInput): URLSearchParams {
  let out = toSearch(current);
  for (const g of COMPARE_GROUPS) out = withGroupParams(out, g, {});
  return out;
}

/** The URL holds a comparison (either group has a param, or `generate` asks for it with none). */
export const hasComparison = (input: ParamsInput) => {
  const p = toSearch(input);
  return p.has("generate") || COMPARE_GROUPS.some((g) => GROUP_PARAMS.some((n) => p.has(`${g}.${n}`)));
};

/**
 * A group's name from its filters: one or two picks read as their values ("EUR/USD",
 * "EUR/USD · Short"); none or more than two read as the fallback ("Group #1").
 */
export function compareGroupLabel(params: URLSearchParams, spec: readonly SpecCategory[], fallback: string): string {
  const keys = keysFromParams(params, spec);
  if (!keys.length || keys.length > 2) return fallback;
  return keys.map((k) => chipLabel(k, spec).replace(/^[^:]*:\s*/, "")).join(" · ");
}

export interface CompareGroupInput {
  readonly label: string;
  readonly filter: TradeFilter;
  readonly range: DateRange;
}

/** A group's filter and range from the URL; `today` in the user's zone for the presets. */
export function compareGroupInput(input: ParamsInput, group: CompareGroupId, today: string, filterOf: (p: URLSearchParams) => TradeFilter, spec: readonly SpecCategory[]): CompareGroupInput {
  const p = groupParams(input, group);
  return { label: compareGroupLabel(p, spec, group === "a" ? "Group #1" : "Group #2"), filter: filterOf(p), range: dateRangeFromParams(p, today, "all") };
}

export interface RepCompareSide {
  readonly label: string;
  /** The range in words ("All time", "Nov 2026"). */
  readonly rangeLabel: string;
  readonly trades: number;
  readonly withR: number;
  readonly wins: number;
  readonly losses: number;
  readonly net: RepAmount;
  readonly winRatePct: number | null;
  readonly profitFactor: number | null;
  readonly expectancyR: number | null;
  readonly expectancyTrades: number;
  readonly avgWin: RepAmount | null;
  readonly avgLoss: RepAmount | null;
  /** ≤ 0; null when no trade in the group has an R. */
  readonly deepestFallR: number | null;
  /** The running total after each trade, keyed by its close day, from zero. */
  readonly cumulative: readonly { readonly key: string; readonly label: string; readonly cum: RepAmount }[];
}

/** One side over trades already in close order. */
export function compareSideFigures(label: string, rangeLabel: string, trades: readonly AnalyticsTrade[], breakevenR: number): RepCompareSide {
  const s = reportStats(trades, breakevenR);
  const side = compareSide(label, trades, breakevenR);
  const rOf = (withR: number, r: number) => (withR ? r : null);
  let seenR = 0;
  return {
    label,
    rangeLabel,
    trades: s.trades,
    withR: s.withR,
    wins: s.wins,
    losses: s.losses,
    net: { r: rOf(s.withR, s.net.r), usd: s.net.money, pips: s.net.pips },
    winRatePct: s.winRatePct,
    profitFactor: s.profitFactor,
    expectancyR: s.expectancyR,
    expectancyTrades: s.expectancyTrades,
    avgWin: s.avgWin ? { r: s.avgWin.r, usd: s.avgWin.money, pips: s.avgWin.pips } : null,
    avgLoss: s.avgLoss ? { r: s.avgLoss.r, usd: s.avgLoss.money, pips: s.avgLoss.pips } : null,
    deepestFallR: s.withR ? side.deepestFallR : null,
    // One point per trade (its close day); the running total keeps the R gathered so far, none yet = no R.
    cumulative: side.cumulative.map((c, i) => {
      if (trades[i]!.r !== null) seenR++;
      return { key: c.day, label: dayLabel(c.day), cum: { r: seenR ? c.cum.r : null, usd: c.cum.money, pips: c.cum.pips } };
    }),
  };
}

/** Both sides: each group's filter and date range over the same trades. */
export function compareFigures(trades: readonly AnalyticsTrade[], groups: readonly [CompareGroupInput, CompareGroupInput], breakevenR: number): readonly [RepCompareSide, RepCompareSide] {
  const side = (g: CompareGroupInput) => {
    const inRange = trades.filter((t) => (!g.range.from || t.day >= g.range.from) && (!g.range.to || t.day <= g.range.to));
    return compareSideFigures(g.label, g.range.label, filterTrades(inRange, g.filter, breakevenR), breakevenR);
  };
  return [side(groups[0]), side(groups[1])];
}
