import "server-only";
import { insightsOfTrade, type Insight } from "@chartemis/core";
import { unstable_rethrow } from "next/navigation";
import { loadDataset } from "@/lib/analytics/dataset";
import { loadInsights } from "@/lib/insights/live";
import { InsightsPopover } from "./insight-list";

/** The trade's own insights and its day's; null when it is outside the analytics set or they can't be worked out. */
async function insightsFor(tradeId: string, pathname: string): Promise<Insight[] | null> {
  try {
    const dataset = await loadDataset(pathname);
    const trade = dataset.trades.find((t) => t.id === tradeId);
    if (!trade) return null;
    const insights = await loadInsights(pathname, dataset, [trade]);
    return insights ? insightsOfTrade(insights.list, trade) : null;
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}

/**
 * The live trade header's Insights button (5E-ii), from your closed live trades. Nothing for a
 * trade outside the analytics set (missed, sample, backtest, still open) or when the insights can't
 * be worked out.
 */
export async function TradeInsights({ tradeId, pathname }: { tradeId: string; pathname: string }) {
  const insights = await insightsFor(tradeId, pathname);
  return insights ? <InsightsPopover insights={insights} /> : null;
}
