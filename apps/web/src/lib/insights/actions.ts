"use server";

import { insightsOfTrade, type Insight } from "@chartemis/core";
import { loadDataset } from "@/lib/analytics/dataset";
import { requireUser } from "@/lib/auth/user";
import { isUuid } from "@/lib/trades/input";
import { loadInsights } from "./live";

/** One trade's own insights and its day's; "not-covered" when it is outside the analytics set (missed, sample, backtest, still open, another account), null when they can't be worked out. Reads only. */
export async function tradeInsights(id: unknown): Promise<Insight[] | "not-covered" | null> {
  await requireUser("/trades");
  if (!isUuid(id)) return null;
  const pathname = `/trades/${id}`;
  const dataset = await loadDataset(pathname);
  const trade = dataset.trades.find((t) => t.id === id);
  if (!trade) return "not-covered";
  const insights = await loadInsights(pathname, dataset, [trade]);
  return insights ? insightsOfTrade(insights.list, trade) : null;
}
