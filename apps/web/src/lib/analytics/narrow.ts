import type { TradeListRow } from "@/lib/trades/mapping";
import { dayKeyOf } from "@/lib/trades/periods";

/** What `narrowRows` needs from the scoped dataset (lib/analytics/scope). */
export interface NarrowScope {
  readonly dataset: { readonly trades: readonly { readonly id: string }[] };
  readonly trades: readonly { readonly id: string }[];
  readonly range: { readonly from?: string; readonly to?: string };
  readonly filtered: boolean;
}

/**
 * The Trades rows the URL's filters and date range select (Phase 5A), through the one predicate
 * (core `filterTrades` on the analytics dataset). A row the dataset doesn't hold (a missed or sample
 * trade, or one on a backtest account, Q125) has nothing to filter on: it is kept only while no
 * filter beyond the date range is on, and only inside the range.
 */
export function narrowRows(rows: readonly TradeListRow[], scoped: NarrowScope, timeZone: string): TradeListRow[] {
  const known = new Set(scoped.dataset.trades.map((t) => t.id));
  const match = new Set(scoped.trades.map((t) => t.id));
  const { from, to } = scoped.range;
  return rows.filter((t) => {
    if (known.has(t.id)) return match.has(t.id);
    if (scoped.filtered) return false;
    const day = dayKeyOf(t, timeZone);
    return (from === undefined || day >= from) && (to === undefined || day <= to);
  });
}
