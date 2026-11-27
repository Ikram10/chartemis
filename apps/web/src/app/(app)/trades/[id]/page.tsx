import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { UnitControl } from "@/components/accounts/header-controls";
import { AppShell } from "@/components/shell/app-shell";
import { LiveTradeBody, LiveTradeSkeleton } from "@/components/trade/live-trade-page";
import { saveExcursion } from "@/lib/trades/actions";
import { loadLiveTrade } from "@/lib/trades/trade-page";

export async function generateMetadata({ params }: PageProps<"/trades/[id]">): Promise<Metadata> {
  const trade = await loadLiveTrade((await params).id);
  return { title: trade ? `${trade.symbol} · ${trade.dateLabel}` : "Trade" };
}

/**
 * One trade (Phase 4B-iii-b): Stats with hand-entered MAE / MFE, Executions and Running P&L. The
 * frame draws at once; the trade streams in behind a placeholder of its shape.
 */
export default function TradePageRoute({ params }: PageProps<"/trades/[id]">) {
  return (
    <AppShell active="trades" variant="app" collapsed>
      <Suspense fallback={<LiveTradeSkeleton />}>
        <Trade params={params} />
      </Suspense>
    </AppShell>
  );
}

async function Trade({ params }: { params: PageProps<"/trades/[id]">["params"] }) {
  const trade = await loadLiveTrade((await params).id);
  if (!trade) notFound();
  return <LiveTradeBody trade={trade} saveExcursion={saveExcursion} viewMode={<UnitControl pathname={`/trades/${trade.id}`} />} />;
}
