import "server-only";
import { dateKeyIn, filterTrades, isEmptyFilter, type TradeFilter } from "@chartemis/core";
import { loadInsights } from "@/lib/insights/live";
import { withInsightKeys } from "@/lib/insights/build";
import { loadDataset, type Dataset, type LiveTrade } from "./dataset";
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
  /** The URL asks for insights that couldn't be worked out: no trade is shown as matching them. */
  readonly insightsUnread?: boolean;
}

/**
 * The dataset narrowed by the page's URL (Phase 5A): one predicate, core `filterTrades`, for every
 * figure. An Insights filter (5E-ii) first works the insights out over the trades the other filters
 * and dates select, then keeps those carrying one.
 */
export async function scopedTrades(pathname: string, searchParams: Promise<ParamsInput> | ParamsInput, defaultRange: Exclude<RangePreset, "custom"> = "all"): Promise<Scoped> {
  const [dataset, params] = await Promise.all([loadDataset(pathname), searchParams]);
  const today = dateKeyIn(new Date(), dataset.timeZone);
  const range = dateRangeFromParams(params, today, defaultRange);
  const base = filterFromParams(params, dataset.tagIndex);
  const filter: TradeFilter = { ...base, from: range.from, to: range.to };
  const common = { dataset, filter, range, filtered: !isEmptyFilter(base), today };
  const { trades, unread } = await filterWithInsights(pathname, dataset, filter);
  return { ...common, trades, ...(unread ? { insightsUnread: true } : {}) };
}

/** `filterTrades` on the dataset, with the insights worked out first when the filter asks for some (none match when they can't be). */
export async function filterWithInsights(pathname: string, dataset: Dataset, filter: TradeFilter): Promise<{ trades: LiveTrade[]; unread: boolean }> {
  if (!filter.insights?.length) return { trades: filterTrades(dataset.trades, filter), unread: false };
  const candidates = filterTrades(dataset.trades, { ...filter, insights: undefined });
  const insights = await loadInsights(pathname, dataset, candidates);
  if (!insights) return { trades: [], unread: true };
  return { trades: filterTrades(withInsightKeys(candidates, insights), filter), unread: false };
}
