import type { NoteDoc } from "@chartemis/core";
import type { NotebookData, NoteFolder, OpenNote } from "@/lib/notebook/data";

/**
 * Extracts searchable plain text from a TipTap NoteDoc without mutating it.
 * Used by the fixture-only Notebook store so edits immediately update navigation previews and search.
 */
export function extractNotePlainText(doc: NoteDoc | null | undefined): string {
  if (!doc?.content?.length) return "";
  const walk = (nodes: readonly { text?: string; content?: readonly unknown[] }[]): string =>
    nodes
      .map((node) => {
        if (typeof node.text === "string") return node.text;
        if (Array.isArray(node.content)) {
          return walk(node.content as readonly { text?: string; content?: readonly unknown[] }[]);
        }
        return "";
      })
      .filter(Boolean)
      .join(" ");
  return doc.content
    .map((block) =>
      Array.isArray(block.content)
        ? walk(block.content as readonly { text?: string; content?: readonly unknown[] }[])
        : "",
    )
    .filter(Boolean)
    .join("\n")
    .trim();
}

export interface LabNoteRecord {
  readonly note: OpenNote;
  readonly updatedAt: string;
}

export interface LabFixtureStore {
  readonly folders: readonly NoteFolder[];
  readonly notesById: Readonly<Record<string, LabNoteRecord>>;
  /** R2: Authoritative permanent-deletion tombstones so deleted baseline or synthetic notes never reappear. */
  readonly deletedNoteIds: Readonly<Record<string, true>>;
  readonly seq: number;
}

/**
 * In-memory SPA-session store for the fixture-only Notebook preview.
 * Preserves simulated folders, created notes, edits, favorites, and trash across client-side
 * `[view]` route transitions (e.g. `trade` -> `note?note=<id>` -> `trash`) while resetting
 * cleanly on every full page reload (no localStorage/sessionStorage or production persistence).
 */
export function createMemoryLabStore(initial: LabFixtureStore) {
  let state: LabFixtureStore = initial;
  const listeners = new Set<() => void>();

  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update: (updater: (prev: LabFixtureStore) => LabFixtureStore) => {
      state = updater(state);
      for (const l of listeners) l();
    },
    reset: (next: LabFixtureStore) => {
      state = next;
      for (const l of listeners) l();
    },
  };
}

/**
 * Builds the initial single authoritative fixture store from base notes and optional dataset notes.
 * Synthetic trade notes from large datasets are merged without duplicating existing trade notes.
 */
export function createInitialLabStore(
  initialFolders: readonly NoteFolder[],
  initialOpenNotes: readonly OpenNote[],
  baseDataNotes: readonly NotebookData["notes"][number][],
): LabFixtureStore {
  const notesById: Record<string, LabNoteRecord> = {};
  const metaById = new Map(baseDataNotes.map((n) => [n.id, n]));

  for (let i = 0; i < initialOpenNotes.length; i++) {
    const n = initialOpenNotes[i]!;
    const meta = metaById.get(n.id);
    notesById[n.id] = {
      note: n,
      updatedAt: meta?.updatedAt ?? `2026-11-1${Math.max(1, 8 - i)}T18:00:00Z`,
    };
  }

  for (const meta of baseDataNotes) {
    if (notesById[meta.id]) continue;
    notesById[meta.id] = {
      note: {
        id: meta.id,
        folderId: meta.folderId,
        tradeId: meta.tradeId,
        sessionId: meta.sessionId,
        title: meta.title,
        body: {
          type: "doc",
          content: meta.text ? [{ type: "paragraph", content: [{ type: "text", text: meta.text }] }] : [{ type: "paragraph" }],
        },
        favorite: meta.favorite,
        trashedAt: meta.trashedAt,
        rev: meta.rev,
      },
      updatedAt: meta.updatedAt,
    };
  }

  return { folders: initialFolders, notesById, deletedNoteIds: {}, seq: 100 };
}

/**
 * R2: Registers additional notes (such as opt-in synthetic dataset notes or variant trade notes)
 * into the authoritative store while respecting permanent deletion tombstones and preserving
 * any existing local mutations.
 */
export function registerLabNotes(
  prev: LabFixtureStore,
  extraMeta: readonly NotebookData["notes"][number][],
): LabFixtureStore {
  let nextNotes: Record<string, LabNoteRecord> | null = null;
  for (const meta of extraMeta) {
    if (meta.id in prev.deletedNoteIds || meta.id in (nextNotes ?? prev.notesById)) continue;
    if (!nextNotes) nextNotes = { ...prev.notesById };
    nextNotes[meta.id] = {
      note: {
        id: meta.id,
        folderId: meta.folderId,
        tradeId: meta.tradeId,
        sessionId: meta.sessionId,
        title: meta.title,
        body: {
          type: "doc",
          content: meta.text
            ? [{ type: "paragraph", content: [{ type: "text", text: meta.text }] }]
            : [{ type: "paragraph" }],
        },
        favorite: meta.favorite,
        trashedAt: meta.trashedAt,
        rev: meta.rev,
      },
      updatedAt: meta.updatedAt,
    };
  }
  return nextNotes ? { ...prev, notesById: nextNotes } : prev;
}

/**
 * Derives `NotebookData["notes"]` from the authoritative `notesById` map.
 * Keeps navigation membership, counts, titles, searchable previews, favorites, and trash in sync
 * without rebuilding the 20,000-row `trades` array.
 */
export function deriveNotebookDataNotes(
  notesById: Readonly<Record<string, LabNoteRecord>>,
): NotebookData["notes"] {
  return Object.values(notesById).map(({ note, updatedAt }) => ({
    id: note.id,
    folderId: note.folderId,
    tradeId: note.tradeId,
    sessionId: note.sessionId,
    title: note.title,
    text: extractNotePlainText(note.body),
    favorite: note.favorite,
    trashedAt: note.trashedAt,
    updatedAt,
    rev: note.rev,
  }));
}

/** Finds the authoritative OpenNote for a given tradeId (if written). */
export function findLabTradeNote(
  notesById: Readonly<Record<string, LabNoteRecord>>,
  tradeId: string,
): OpenNote | null {
  for (const rec of Object.values(notesById)) {
    if (rec.note.tradeId === tradeId) return rec.note;
  }
  return null;
}

/**
 * Upserts a saved note (trade or personal) into `notesById`, preserving independent identities.
 * R1: Refuses to silently reassign an existing note ID to a different trade.
 */
export function upsertLabNote(
  prev: Readonly<Record<string, LabNoteRecord>>,
  input: {
    readonly id: string;
    readonly folderId: string;
    readonly tradeId: string | null;
    readonly sessionId?: string | null;
    readonly title: string;
    readonly body: NoteDoc;
    readonly rev: number;
    readonly updatedAt: string;
  },
): Readonly<Record<string, LabNoteRecord>> {
  const existing = prev[input.id]?.note;
  if (existing?.tradeId && input.tradeId && existing.tradeId !== input.tradeId) {
    return prev;
  }
  return {
    ...prev,
    [input.id]: {
      note: {
        id: input.id,
        folderId: input.folderId,
        tradeId: input.tradeId,
        sessionId: input.sessionId ?? existing?.sessionId ?? null,
        sessionMeta: existing?.sessionMeta,
        title: input.title,
        body: input.body,
        favorite: existing?.favorite ?? false,
        trashedAt: existing?.trashedAt ?? null,
        rev: input.rev,
      },
      updatedAt: input.updatedAt,
    },
  };
}
