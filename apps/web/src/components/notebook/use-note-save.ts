"use client";

import type { NoteDoc } from "@chartemis/core";
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";

/**
 * Autosave for one note (4E-i): edits wait 800 ms, then one save goes out at a time with the note's
 * rev; an edit made meanwhile goes in the next save. A conflict or a refusal stops saving until the
 * page is reloaded, so nothing newer is overwritten. Leaving with an unsaved edit asks first.
 */
export type SaveStatus = { readonly kind: "idle" | "pending" | "saving" | "saved" } | { readonly kind: "error"; readonly message: string; readonly stopped: boolean };

export type SaveNoteAction = (
  id: string,
  rev: number,
  input: { folderId: string; tradeId: string | null; sessionId?: string | null; title: string; body: NoteDoc; moved?: boolean },
) => Promise<{ ok: true; rev: number } | { ok: false; message: string; conflict?: boolean }>;

export interface NoteDraft {
  readonly folderId: string;
  /** The note changes folder in this save (the list refreshes after it). */
  readonly moved?: boolean;
  readonly title: string;
  readonly body: NoteDoc;
}

const DELAY = 800;

export function useNoteSave({
  id,
  rev,
  tradeId,
  sessionId = null,
  save,
  onSaved,
  revRef: sharedRev,
}: {
  id: string | null;
  rev: number;
  tradeId: string | null;
  /** A session note's session (0027): every save names it. */
  sessionId?: string | null;
  save: SaveNoteAction;
  onSaved?: (rev: number) => void;
  /** The note's latest rev, shared with its favourite and trash buttons so neither goes stale. */
  revRef?: MutableRefObject<number>;
}) {
  const [status, setStatus] = useState<SaveStatus>({ kind: "idle" });
  // A note with no row yet (a trade note before its first save) gets its id at its first save.
  const idRef = useRef<string | null>(id);
  const ownRev = useRef(rev);
  const revRef = sharedRev ?? ownRev;
  const pending = useRef<NoteDraft | null>(null);
  const inFlight = useRef(false);
  const stopped = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // One save at a time; an edit made while one is out goes in the next round of this loop.
  const run = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      while (pending.current && !stopped.current) {
        const draft = pending.current;
        pending.current = null;
        setStatus({ kind: "saving" });
        try {
          idRef.current ??= crypto.randomUUID();
          const res = await save(idRef.current, revRef.current, { folderId: draft.folderId, tradeId, ...(sessionId ? { sessionId } : {}), title: draft.title, body: draft.body, ...(draft.moved ? { moved: true } : {}) });
          if (res.ok) {
            revRef.current = res.rev;
            onSaved?.(res.rev);
            setStatus(pending.current ? { kind: "pending" } : { kind: "saved" });
          } else {
            // A refusal won't save as it is, and a conflict means a newer version exists: stop until reload.
            stopped.current = true;
            pending.current = draft;
            setStatus({ kind: "error", message: res.message, stopped: true });
          }
        } catch {
          pending.current = pending.current ?? draft;
          setStatus({ kind: "error", message: "That didn't save. Check your connection; it will try again with your next edit.", stopped: false });
          return;
        }
      }
    } finally {
      inFlight.current = false;
    }
  }, [tradeId, sessionId, save, onSaved, revRef]);

  const schedule = useCallback(
    (draft: NoteDraft) => {
      // A move waiting in a draft stays a move when an edit follows it before the save goes out.
      pending.current = pending.current?.moved && !draft.moved ? { ...draft, moved: true } : draft;
      if (stopped.current) return;
      setStatus({ kind: "pending" });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void run(), DELAY);
    },
    [run],
  );

  /** Save now (on blur, or before a template replaces the body). */
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    void run();
  }, [run]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current || inFlight.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      if (timer.current) clearTimeout(timer.current);
      // Leaving inside the app: send what is waiting.
      if (pending.current && !stopped.current) void run();
    };
  }, [run]);

  return { status, schedule, flush, rev: () => revRef.current };
}

export function saveStatusText(s: SaveStatus): string {
  switch (s.kind) {
    case "idle":
      return "";
    case "pending":
      return "Unsaved changes";
    case "saving":
      return "Saving…";
    case "saved":
      return "Saved";
    case "error":
      return s.message;
  }
}
