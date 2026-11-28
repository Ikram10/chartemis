"use client";

import { TradeNoteBody, type NoteActions } from "@/components/notebook/note-panes";
import { LiveTradePage } from "@/components/trade/live-trade-page";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { LAB_NB_FOLDERS, LAB_NB_NOTES, LAB_NB_TEMPLATES } from "@/lab/app-shell-notebook";
import { LAB_TRADE_LINKS } from "@/lab/app-shell-trade";
import type { LiveTrade } from "@/lib/trades/trade-page";

const ok = async (_id: string, rev: number) => ({ ok: true as const, rev: rev + 1 });
const NOTE_ACTIONS: NoteActions = { saveNote: ok, setFavorite: (id, _f, rev) => ok(id, rev), setTrashed: (id, _t, rev) => ok(id, rev), deleteNote: (id, rev) => ok(id, rev) };

/** The lab pretends to save: the rev goes up and the page keeps the value. Prev / next stay in the lab. */
export function LabLiveTrade({ trade, defaultTab }: { trade: LiveTrade; defaultTab?: "stats" | "strategy" | "notes" }) {
  const folder = LAB_NB_FOLDERS[0]!;
  // The Notes tab (4E-i): 16 Nov's sample note from the lab Notebook.
  const notes = (
    <TradeNoteBody tradeId={trade.id} note={LAB_NB_NOTES[0] ? { ...LAB_NB_NOTES[0], tradeId: trade.id } : null} folderId={folder.id} templates={LAB_NB_TEMPLATES} defaultTemplateId={folder.defaultTemplateId} actions={NOTE_ACTIONS} />
  );
  return <LiveTradePage trade={trade} saveExcursion={async (_id, rev) => ({ ok: true, rev: rev + 1 })} viewMode={<ViewModeSwitch currency="USD" />} links={LAB_TRADE_LINKS} defaultTab={defaultTab} notes={notes} />;
}
