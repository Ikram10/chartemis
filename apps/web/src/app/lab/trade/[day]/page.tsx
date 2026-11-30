import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TradePage, type TabId } from "@/components/trade/trade-page";
import type { PaneId } from "@/components/trade/trade-pane";
import { TRADE_PAGES, tradePage } from "@/lab/trade-page-data";

const TABS: readonly TabId[] = ["stats", "strategy", "executions", "attachments"];
const PANES: readonly PaneId[] = ["chart", "notes", "running-pnl"];

export function generateStaticParams() {
  return TRADE_PAGES.map((t) => ({ day: t.slug }));
}

/** Reads the lab query (`?tab=strategy`, `?pane=running-pnl`) at request time. */
async function WithQuery({ day, searchParams }: { day: string; searchParams: PageProps<"/lab/trade/[day]">["searchParams"] }) {
  const { tab, pane, insights } = await searchParams;
  const trade = tradePage(day)!;
  return (
    <TradePage
      trade={trade}
      tab={TABS.find((t) => t === tab)}
      pane={PANES.find((p) => p === pane)}
      insightsOpen={insights === "open"}
    />
  );
}

export default async function LabTradePage({ params, searchParams }: PageProps<"/lab/trade/[day]">) {
  const { day } = await params;
  const trade = tradePage(day);
  if (!trade) notFound();
  // The prerendered default view is the fallback; the query only picks the open tabs.
  return (
    <Suspense fallback={<TradePage trade={trade} />}>
      <WithQuery day={day} searchParams={searchParams} />
    </Suspense>
  );
}
