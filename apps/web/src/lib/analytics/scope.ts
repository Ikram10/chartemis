import "server-only";
import { dateKeyIn, filterTrades, isEmptyFilter, weekdayOf, type TradeFilter } from "@chartemis/core";
import { loadInsights } from "@/lib/insights/live";
import { withInsightKeys } from "@/lib/insights/build";
import { JOURNAL_SCOPE, loadDataset, type Dataset, type LiveTrade } from "./dataset";
import { dateRangeFromParams, filterFromParams, type DateRange, type ParamsInput, type RangePreset } from "./filter-params";

export interface Scoped {
  readonly dataset: Dataset;
  /** The trades the URL's filters and date range select, in close order. */
  readonly trades: readonly LiveTrade[];
  readonly filter: TradeFilter;
  readonly range: DateRange;
  /** Filters other than the date range are on. */
  readonly filtered: boolean;
  /** Today in the user's zone. */
  readonly today: string;
}

/** The URL asks for insights that couldn't be worked out: the page shows its "couldn't be read" state, never "no matches". */
export class InsightsUnavailable extends Error {
  constructor() {
    super("Insights couldn't be worked out");
  }
}

/**
 * The dataset narrowed by the page's URL (Phase 5A): one predicate, core `filterTrades`, for every
 * figure. An Insights filter (5E-ii) first works the insights out over the trades the other filters
 * and dates select, then keeps those carrying one.
 */
export async function scopedTrades(pathname: string, searchParams: Promise<ParamsInput> | ParamsInput, defaultRange: Exclude<RangePreset, "custom"> = "all"): Promise<Scoped> {
  const [dataset, params] = await Promise.all([loadDataset(pathname), searchParams]);
  return scopedDataset(pathname, dataset, params, defaultRange);
}

async function scopedDataset(pathname: string, dataset: Dataset, params: ParamsInput, defaultRange: Exclude<RangePreset, "custom">): Promise<Scoped> {
  const today = dateKeyIn(new Date(), dataset.timeZone);
  const range = dateRangeFromParams(params, today, defaultRange);
  // N05: the dataset carries each grade's missed rules, so `rule_missed=` narrows here.
  const base = filterFromParams(params, dataset.tagIndex);
  const filter: TradeFilter = { ...base, from: range.from, to: range.to };
  const common = { dataset, filter, range, filtered: !isEmptyFilter(base), today };
  return { ...common, trades: await filterWithInsights(pathname, dataset, filter) };
}

/** Weekly examples use close weekdays, whereas the Trades weekday filter uses the open day. */
export async function scopedJournalTrades(pathname: string, params: ParamsInput, tag: string): Promise<Scoped> {
  const dataset = await loadDataset(pathname, JOURNAL_SCOPE);
  const scoped = await scopedDataset(pathname, dataset, params, "all");
  // An expired tag must never silently widen a review to every graded trade.
  if (!dataset.tagIndex.has(tag)) return { ...scoped, trades: [] };
  const trades = scoped.trades.filter((t) => {
    const grade = dataset.grades.get(t.id);
    return grade && !grade.snapshot.discretionary && weekdayOf(t.day) <= 4;
  });
  return { ...scoped, trades };
}

/**
 * `filterTrades` on the dataset, with the insights worked out first when the filter asks for some.
 * Throws `InsightsUnavailable` when they can't be, or when an asked insight couldn't be decided.
 */
export async function filterWithInsights(pathname: string, dataset: Dataset, filter: TradeFilter): Promise<LiveTrade[]> {
  if (!filter.insights?.length) return filterTrades(dataset.trades, filter);
  const candidates = filterTrades(dataset.trades, { ...filter, insights: undefined });
  const insights = await loadInsights(pathname, dataset, candidates);
  if (!insights || filter.insights.some((k) => (insights.undecided as readonly string[]).includes(k))) throw new InsightsUnavailable();
  return filterTrades(withInsightKeys(candidates, insights.list), filter);
}
