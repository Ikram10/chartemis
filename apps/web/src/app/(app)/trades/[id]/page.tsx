import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { UnitControl } from "@/components/accounts/header-controls";
import { AppShell } from "@/components/shell/app-shell";
import { TradeInsights } from "@/components/insights/trade-insights";
import { Skeleton } from "@/components/ui/skeleton";
import { AppAttachmentGallery } from "@/components/attachments/app-gallery";
import { TradeNoteBody } from "@/components/notebook/note-panes";
import { SaveIdentity } from "@/components/notebook/use-saved-doc";
import { requireUser } from "@/lib/auth/user";
import { LiveTradeBody, LiveTradeSkeleton } from "@/components/trade/live-trade-page";
import { deleteNote, findTradeNote, saveNote, setNoteFavorite, setNoteTrashed } from "@/lib/notebook/actions";
import { loadTradeNote } from "@/lib/notebook/data";
import { isUuid } from "@/lib/notebook/input";
import { saveExcursion, setTradeRemoved } from "@/lib/trades/actions";
import { confirmStop, correctStop } from "@/lib/trades/stop-actions";
import { TradeManage } from "@/components/trade/trade-manage";
import { loadLiveTrade } from "@/lib/trades/trade-page";
import { pairLabel } from "@/lib/format";
import { tradeTab } from "@/lib/review/links";

export async function generateMetadata({ params }: PageProps<"/trades/[id]">): Promise<Metadata> {
  const trade = await loadLiveTrade((await params).id);
  return { title: trade ? `${pairLabel(trade.symbol)} · ${trade.dateLabel}` : "Trade" };
}

/**
 * One trade (Phase 4B-iii-b): Stats with hand-entered MAE / MFE, Executions and Running P&L. The
 * frame draws at once; the trade streams in behind a placeholder of its shape.
 */
export default function TradePageRoute({ params, searchParams }: PageProps<"/trades/[id]">) {
  return (
    <AppShell active="trades" variant="app" collapsed>
      <Suspense fallback={<LiveTradeSkeleton />}>
        <Trade params={params} searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

async function Trade({ params, searchParams }: PageProps<"/trades/[id]">) {
  const id = (await params).id;
  // The note loads beside the trade. It is extra: if it can't be read the trade still shows, without the Notes tab.
  const [trade, note, query, user] = await Promise.all([
    loadLiveTrade(id),
    isUuid(id)
      ? loadTradeNote(`/trades/${id}`, id).catch((e: unknown) => {
          unstable_rethrow(e);
          console.error("Trade page: the trade's note couldn't be read");
          return null;
        })
      : Promise.resolve(null),
    searchParams,
    requireUser(`/trades/${id}`),
  ]);
  if (!trade) notFound();
  const tab = trade.tradeType === "missed" ? "stats" : tradeTab(query.tab);
  // Edit and Remove (audit P0-1): a live or missed trade on an active account, never a backtest one
  // (a session's trades are removed from its list). Edit only for a trade typed by hand.
  const manageable = trade.accountActive && !trade.backtestSessionId && trade.tradeType !== "sample";
  return (
    <LiveTradeBody
      key={`${trade.id}:${tab}`}
      defaultTab={tab}
      trade={trade}
      saveExcursion={saveExcursion}
      stopActions={trade.tradeType === "live" ? { confirm: confirmStop, correct: correctStop } : undefined}
      manage={
        manageable ? (
          <TradeManage id={trade.id} rev={trade.rev} editHref={trade.source === "manual" ? `/trades/${trade.id}/edit` : null} remove={setTradeRemoved} />
        ) : undefined
      }
      viewMode={<UnitControl pathname={`/trades/${trade.id}`} />}
      attachments={<AppAttachmentGallery owner={{ kind: "trade", id: trade.id }} />}
      insights={
        <Suspense fallback={<Skeleton variant="outline" aria-hidden className="h-8 w-28" />}>
          <TradeInsights tradeId={trade.id} pathname={`/trades/${trade.id}`} />
        </Suspense>
      }
      notes={
        note ? (
          <SaveIdentity userId={user.id}>
            <TradeNoteBody
              tradeId={trade.id}
              note={note.note}
              folderId={note.folderId}
              templates={note.templates}
              defaultTemplateId={note.defaultTemplateId}
              actions={{ saveNote: saveNote.bind(null, user.id), setFavorite: setNoteFavorite, setTrashed: setNoteTrashed, deleteNote, findTradeNote }}
            />
          </SaveIdentity>
        ) : undefined
      }
    />
  );
}
