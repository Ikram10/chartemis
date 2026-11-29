import "server-only";
import { dateKeyIn, filterTrades, isEmptyFilter, type TradeFilter } from "@chartemis/core";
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
}

/** The dataset narrowed by the page's URL (Phase 5A): one predicate, core `filterTrades`, for every figure. */
export async function scopedTrades(pathname: string, searchParams: Promise<ParamsInput> | ParamsInput, defaultRange: Exclude<RangePreset, "custom"> = "all"): Promise<Scoped> {
  const [dataset, params] = await Promise.all([loadDataset(pathname), searchParams]);
  const today = dateKeyIn(new Date(), dataset.timeZone);
  const range = dateRangeFromParams(params, today, defaultRange);
  const base = filterFromParams(params, dataset.tagIndex);
  const filter: TradeFilter = { ...base, from: range.from, to: range.to };
  return { dataset, trades: filterTrades(dataset.trades, filter), filter, range, filtered: !isEmptyFilter(base), today };
}
