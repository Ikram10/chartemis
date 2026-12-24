"use client";

import { TradeNoteBody, type NoteActions } from "@/components/notebook/note-panes";
import { LiveTradePage } from "@/components/trade/live-trade-page";
import { TradeManage } from "@/components/trade/trade-manage";
import type { StopActions } from "@/components/trade/stop-source";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { LAB_NB_FOLDERS, LAB_NB_NOTES, LAB_NB_TEMPLATES } from "@/lab/app-shell-notebook";
import { LAB_TRADE_LINKS } from "@/lab/app-shell-trade";
import { labExecutionStarsFor } from "@/lab/execution-stars-fixtures";
import { AttachmentBackendProvider } from "@/components/attachments/backend-context";
import { AttachmentGallery } from "@/components/attachments/attachment-gallery";
import { LAB_ATTACHMENTS } from "@/lab/lab-attachments";
import { InsightsPopover } from "@/components/insights/insight-list";
import { labLiveInsightsOfTrade } from "@/lab/insights-live";
import type { LiveTrade } from "@/lib/trades/trade-page";

// 16 Nov's trade has two sample screenshots; nothing is uploaded in the lab.
const LAB_FILES = LAB_ATTACHMENTS;

const ok = async (_id: string, rev: number) => ({ ok: true as const, rev: rev + 1 });
const NOTE_ACTIONS: NoteActions = { saveNote: ok, setFavorite: (id, _f, rev) => ok(id, rev), setTrashed: (id, _t, rev) => ok(id, rev), deleteNote: (id, rev) => ok(id, rev) };

const LAB_STOP_ACTIONS: StopActions = {
  confirm: async () => ({ ok: true }),
  correct: async (_id, rev, stop) => (Number.isFinite(Number(stop.replace(",", "."))) ? { ok: true, rev: rev + 1 } : { ok: false, message: "Type the stop as a price." }),
};

/** The lab pretends to save: the rev goes up and the page keeps the value. Prev / next stay in the lab. */
export function LabLiveTrade({ trade, defaultTab }: { trade: LiveTrade; defaultTab?: "stats" | "strategy" | "notes" | "attachments" }) {
  const folder = LAB_NB_FOLDERS[0]!;
  // The Notes tab (4E-i): 16 Nov's sample note from the lab Notebook.
  const notes = (
    <TradeNoteBody tradeId={trade.id} note={LAB_NB_NOTES[0] ? { ...LAB_NB_NOTES[0], tradeId: trade.id } : null} folderId={folder.id} templates={LAB_NB_TEMPLATES} defaultTemplateId={folder.defaultTemplateId} actions={NOTE_ACTIONS} />
  );
  return (
    <AttachmentBackendProvider backend={LAB_FILES}>
      <LiveTradePage
        trade={trade}
        executionStars={labExecutionStarsFor(trade.dateLabel)}
        saveExcursion={async (_id, rev) => ({ ok: true, rev: rev + 1 })}
        // Confirm and Correct pretend to save (0037); the lab's 17 Nov stop is the unconfirmed one.
        stopActions={LAB_STOP_ACTIONS}
        viewMode={<ViewModeSwitch currency="USD" />}
        links={LAB_TRADE_LINKS}
        defaultTab={defaultTab}
        notes={notes}
        packNote={LAB_NB_NOTES[0] ?? null}
        attachments={<AttachmentGallery owner={{ kind: "trade", id: trade.id }} />}
        insights={<InsightsPopover insights={labLiveInsightsOfTrade(trade.id)} />}
        // Edit and Remove (audit P0-1): Remove pretends to archive. The fixture trades are imported, so, as in the app, no Edit.
        manage={<TradeManage id={trade.id} rev={trade.rev} editHref={trade.source === "manual" ? "/lab/add-trade/filled" : null} remove={async (_id, _removed, rev) => ({ ok: true, rev: (rev as number) + 1 })} />}
      />
    </AttachmentBackendProvider>
  );
}
