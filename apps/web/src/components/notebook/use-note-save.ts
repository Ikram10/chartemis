import type { NoteDoc } from "@chartemis/core";
import type { ExistingNote } from "./save-coordinator";

/**
 * A note's save (4E-i): its id and the rev it was loaded on, the folder, trade (a trade note), session
 * (a session note), title and body. rev 0 creates it with this id. Saves are queued and ordered by the
 * tab's save coordinator (`save-coordinator.ts`, S3 Live), one at a time per note.
 */
export type SaveNoteAction = (
  id: string,
  rev: number,
  input: { folderId: string; tradeId: string | null; sessionId?: string | null; title: string; body: NoteDoc; moved?: boolean },
) => Promise<{ ok: true; rev: number } | { ok: false; message: string; conflict?: boolean }>;

/** What the server holds for a trade's note (a refused or unanswered first save checks it). */
export type FindTradeNoteAction = (tradeId: string) => Promise<{ ok: true; note: ExistingNote | null } | { ok: false; message: string }>;

export interface NoteDraft {
  readonly folderId: string;
  /** The note changes folder in this save (the list refreshes after it). */
  readonly moved?: boolean;
  readonly title: string;
  readonly body: NoteDoc;
}

/** A move waiting in a draft stays a move when an edit follows it before the save goes out. */
export const mergeNoteDrafts = (waiting: NoteDraft, next: NoteDraft): NoteDraft => (waiting.moved && !next.moved ? { ...next, moved: true } : next);
