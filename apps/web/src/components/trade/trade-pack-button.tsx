"use client";

import { noteText, type NoteNode } from "@chartemis/core";
import { CopyPackButton } from "@/components/copy-pack-button";
import { useDocView } from "@/components/notebook/use-saved-doc";
import { tradeNoteKey } from "@/components/notebook/save-coordinator";
import { tradePack } from "@/lib/review-pack/pack";
import type { LiveTrade } from "@/lib/trades/trade-page";
import { useViewMode } from "@/lib/view-mode";

/** The trade's note as the page loaded it; null with none, "unread" when it couldn't be read. */
export type PackNote = { readonly body: unknown; readonly trashedAt: string | null } | "unread" | null;

/** Copy for AI on a trade: the page's figures, its grade as shown (`stars` too) and the newest note text in this tab. */
export function TradePackButton({ trade, note, stars }: { trade: LiveTrade; note: PackNote; stars: number | null }) {
  const privacy = useViewMode((s) => s.mode === "privacy");
  const doc = useDocView(tradeNoteKey(trade.id));
  const loaded = note !== null && note !== "unread" ? note : null;
  // What you typed comes first, then what this tab last saved, then what the page loaded; a note in the trash counts as none.
  const typed = doc?.local ?? (loaded?.trashedAt ? null : (doc?.saved ?? loaded));
  const body = (typed as { readonly body?: unknown } | null)?.body as NoteNode | null | undefined;
  return (
    <CopyPackButton
      variant="ghost"
      build={() => tradePack({ ...trade, grade: trade.grade && { ...trade.grade, executionStars: stars } }, { privacy, note: body ? noteText(body) : null, noteUnread: note === "unread" && !body })}
    />
  );
}
