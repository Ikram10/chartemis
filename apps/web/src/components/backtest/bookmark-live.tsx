"use client";

import type { BacktestBookmark } from "@chartemis/core";
import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { BookmarkResult } from "@/lib/backtest/bookmark-actions";
import { BookmarkStrip, type BookmarkInstrument, type BookmarkMoveOffer } from "./bookmark-strip";
import type { EntryRowResume } from "./entry-row";
import { Workbench } from "./workbench";

/**
 * The live session page's replay bookmark (N06, 0040): the strip and the entry row share one state, so
 * Resume fills the row and a saved trade offers to move the bookmark. The strip and the row sit in
 * different parts of the session page, hence a provider around it. Saves carry the rev they were based
 * on; a stale one is refused and says so.
 */
interface BookmarkState {
  readonly bookmark: BacktestBookmark | null;
  readonly savedAt: string | null;
  readonly resume: EntryRowResume | null;
  readonly moveOffer: BookmarkMoveOffer | null;
  readonly save: (b: BacktestBookmark) => Promise<{ ok: true } | { ok: false; message: string }>;
  readonly onResume: (row: { date: string; open: string; symbol: string | null }) => void;
  readonly onSaved: (saved: { readonly symbol: string; readonly closeAt: string }) => void;
  readonly dismissMove: () => void;
}

type StoredBookmarkView = { readonly bookmark: BacktestBookmark | null; readonly rev: number; readonly savedAt: string | null; readonly failed?: boolean };

/** Whether a server render brought a different stored bookmark than the one last taken from the server. */
export function serverMoved(seen: StoredBookmarkView, next: StoredBookmarkView): boolean {
  return next.rev !== seen.rev || next.savedAt !== seen.savedAt || !!next.failed !== !!seen.failed;
}

const Ctx = createContext<BookmarkState | null>(null);

export function BookmarkProvider({
  session,
  initial,
  save,
  children,
}: {
  session: string;
  initial: StoredBookmarkView;
  save: (sessionId: unknown, rev: unknown, bookmark: unknown) => Promise<BookmarkResult>;
  children: ReactNode;
}) {
  const router = useRouter();
  const [stored, setStored] = useState(initial);
  // A refresh (after a conflict, or any server render) brings a newer stored bookmark: take it and its rev,
  // so the strip shows it and the next save is based on it.
  const [seen, setSeen] = useState(initial);
  if (initial !== seen && serverMoved(seen, initial)) {
    setSeen(initial);
    setStored(initial);
  }
  // One save at a time, so a second save never reuses the rev the first one spends.
  const busy = useRef(false);
  const [resume, setResume] = useState<EntryRowResume | null>(null);
  const [moveOffer, setMoveOffer] = useState<BookmarkMoveOffer | null>(null);

  const saveBookmark = useCallback(
    async (b: BacktestBookmark) => {
      if (stored.failed) return { ok: false as const, message: "Your bookmark couldn't be loaded, so nothing was saved. Reload the page, then try again." };
      if (busy.current) return { ok: false as const, message: "The last bookmark save is still going. Try again in a moment." };
      busy.current = true;
      try {
        const res = await save(session, stored.rev, b);
        if (!res.ok) {
          // Another tab or device saved first: fetch the page again so its bookmark shows.
          if (res.conflict) router.refresh();
          return { ok: false as const, message: res.message };
        }
        setStored({ bookmark: b, rev: res.rev, savedAt: res.savedAt, failed: false });
        return { ok: true as const };
      } finally {
        busy.current = false;
      }
    },
    [save, session, stored.failed, stored.rev, router],
  );
  const onResume = useCallback((row: { date: string; open: string; symbol: string | null }) => setResume((r) => ({ n: (r?.n ?? 0) + 1, date: row.date, open: row.open, symbol: row.symbol })), []);
  const onSaved = useCallback((saved: { readonly symbol: string; readonly closeAt: string }) => setMoveOffer({ at: saved.closeAt, symbol: saved.symbol }), []);
  const dismissMove = useCallback(() => setMoveOffer(null), []);

  const value = useMemo<BookmarkState>(
    () => ({ bookmark: stored.bookmark, savedAt: stored.savedAt, resume, moveOffer, save: saveBookmark, onResume, onSaved, dismissMove }),
    [stored, resume, moveOffer, saveBookmark, onResume, onSaved, dismissMove],
  );
  return <Ctx value={value}>{children}</Ctx>;
}

function useBookmark(): BookmarkState {
  const v = use(Ctx);
  if (!v) throw new Error("BookmarkProvider is missing");
  return v;
}

/** The strip, above the entry row (read only on an archived session). */
export function LiveBookmarkStrip({ archived, rowZone, instruments }: { archived: boolean; rowZone: string; instruments: readonly BookmarkInstrument[] }) {
  const b = useBookmark();
  return (
    <BookmarkStrip
      bookmark={b.bookmark}
      savedAt={b.savedAt}
      archived={archived}
      rowZone={rowZone}
      instruments={instruments}
      onResume={b.onResume}
      onSave={b.save}
      moveOffer={b.moveOffer}
      onDismissMove={b.dismissMove}
    />
  );
}

/** The workbench, resumed from the bookmark and reporting each saved trade to it. */
export function BookmarkWorkbench(props: Omit<ComponentProps<typeof Workbench>, "resume" | "onSaved">) {
  const b = useBookmark();
  return <Workbench {...props} resume={b.resume} onSaved={b.onSaved} />;
}
