"use client";

import { ArrowLeft, NotebookPen } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AccountSelector } from "@/components/accounts/account-selector";
import { AttachmentBackendProvider } from "@/components/attachments/backend-context";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { NotebookFrame, type FolderActions, type NotebookView } from "@/components/notebook/live-notebook";
import { WEEKLY_FOLDER } from "@/components/notebook/shared";
import { DayPane, NoNoteOpen, OwnNotePane, RecapPane, TradeNotePane, type NoteActions, type NotePaneLinks, type SaveDayAction } from "@/components/notebook/note-panes";
import { TemplatesManager, type TemplateActions } from "@/components/notebook/templates-manager";
import type { TradeGradeState } from "@/components/notebook/trade-summary";
import type { SaveNoteAction } from "@/components/notebook/use-note-save";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { useLabPremiumPreview } from "@/components/shell/use-premium-design";
import { GradeSummaryBar } from "@/components/trade/grade-summary";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import {
  buildLargeLabNotebook,
  LAB_DAY_18,
  LAB_DAY_19,
  LAB_NB_FOLDERS,
  LAB_NB_NOTES,
  LAB_NOTEBOOK,
  LAB_TRADE_16,
  LAB_TRADE_17,
  LAB_TRADE_19,
  LAB_TRADE_BE,
  LAB_TRADE_DISCRETIONARY,
  LAB_TRADE_LONG,
  LAB_TRADE_MISSED,
  LAB_TRADE_NO_R,
  LAB_TRADE_SAMPLE,
  LAB_VARIANT_TRADE_NOTES,
  labTradeSlugOf,
  type LabNotebookView,
} from "@/lab/app-shell-notebook";
import { labLiveTrade } from "@/lab/app-shell-trade";
import { LAB_ATTACHMENTS } from "@/lab/lab-attachments";
import { FTMO_ACCOUNT, toSelectorAccount } from "@/lab/settings-data";
import type { JournalDayFull, NotebookData, OpenNote } from "@/lib/notebook/data";
import {
  createInitialLabStore,
  createMemoryLabStore,
  deriveNotebookDataNotes,
  findLabTradeNote,
  registerLabNotes,
  upsertLabNote,
  type LabNoteRecord,
} from "@/lab/lab-notebook-state";

// The lab pretends to save: each call succeeds with the next rev, and nothing is kept.
const ok = async (_id: string, rev: number) => ({ ok: true as const, rev: rev + 1 });
const created = async () => ({ ok: true as const, id: "00000000-0000-4000-a000-000000000099" });
const DEFAULT_NOTE_ACTIONS: NoteActions = {
  saveNote: ok,
  setFavorite: (id, _f, rev) => ok(id, rev),
  setTrashed: (id, _t, rev) => ok(id, rev),
  deleteNote: (id, rev) => ok(id, rev),
};
const FOLDER_ACTIONS: FolderActions = {
  createFolder: created,
  createNote: created,
  saveFolder: ok,
  deleteFolder: ok,
  emptyTrash: async () => ({ ok: true, rev: 1 }),
};
const TEMPLATE_ACTIONS: TemplateActions = {
  createTemplate: created,
  addOffer: created,
  saveTemplate: ok,
  deleteTemplate: ok,
  saveFolder: ok,
};
const saveDay: SaveDayAction = async (_day, rev) => ({ ok: true, rev: rev + 1 });

// 16 Nov's trade has two sample screenshots; nothing is uploaded in the lab.
const LAB_FILES = LAB_ATTACHMENTS;

const tradeFolder = LAB_NB_FOLDERS[0]!;
const dayFolder = LAB_NB_FOLDERS[1]!;
const ofDay = (d: string) => LAB_NOTEBOOK.trades.filter((t) => t.closedAt?.startsWith(d));

function withLabQueries(path: string, premium: boolean, dataset: "1000" | "20000" | null = null): string {
  const [base, hash] = path.split("#");
  const params: string[] = [];
  if (dataset && !base!.includes("dataset=")) params.push(`dataset=${dataset}`);
  if (premium && !base!.includes("design=premium")) params.push("design=premium");
  if (!params.length) return path;
  const sep = base!.includes("?") ? "&" : "?";
  return `${base}${sep}${params.join("&")}${hash ? `#${hash}` : ""}`;
}

function withPremiumQuery(path: string, premium: boolean): string {
  return withLabQueries(path, premium, null);
}

/**
 * Fixture-only href mapper (S3A / S3B — F2, F7 & R1):
 * - Maps folder destinations to `/lab/app-shell/notebook/trade?design=premium&folder=<key>` so mobile
 *   and folder routes stay inside the lab NotebookFrame.
 * - Maps every fixture trade, note, day, recap, weekly review, and session to its exact fixture document
 *   without silently substituting an unrelated document or escaping into signed-in routes.
 * - Preserves opt-in large-folder `?dataset=1000|20000` when active.
 */
function resolveLabNotebookHref(liveHref: string, premium: boolean, dataset: "1000" | "20000" | null = null): string {
  if (liveHref.startsWith("/lab/")) return withLabQueries(liveHref, premium, null);
  if (liveHref === "/notebook") return withLabQueries("/lab/app-shell/notebook/trade?folder=all", premium, dataset);
  if (liveHref.startsWith("/notebook/folder/")) {
    const key = liveHref.slice("/notebook/folder/".length);
    if (key === WEEKLY_FOLDER) return withLabQueries("/lab/app-shell/notebook/weekly", premium, dataset);
    return withLabQueries(`/lab/app-shell/notebook/trade?folder=${encodeURIComponent(key)}`, premium, dataset);
  }
  if (liveHref.startsWith("/notebook/trade/")) {
    const id = liveHref.slice("/notebook/trade/".length);
    if (id === LAB_TRADE_16.id) return withLabQueries("/lab/app-shell/notebook/trade", premium, dataset);
    if (id === LAB_TRADE_19.id) return withLabQueries("/lab/app-shell/notebook/trade-empty", premium, dataset);
    return withLabQueries(`/lab/app-shell/notebook/trade?trade=${encodeURIComponent(id)}`, premium, dataset);
  }
  if (liveHref.startsWith("/notebook/note/")) {
    const id = liveHref.slice("/notebook/note/".length);
    if (id === LAB_NB_NOTES[1]!.id) return withLabQueries("/lab/app-shell/notebook/note", premium, dataset);
    if (id === LAB_NB_NOTES[2]!.id) return withLabQueries("/lab/app-shell/notebook/trash", premium, dataset);
    if (id === LAB_NB_NOTES[3]!.id) return withLabQueries("/lab/app-shell/notebook/session", premium, dataset);
    return withLabQueries(`/lab/app-shell/notebook/note?note=${encodeURIComponent(id)}`, premium, dataset);
  }
  if (liveHref.startsWith("/notebook/day/")) {
    const d = liveHref.slice("/notebook/day/".length);
    if (d === "2026-11-19") return withLabQueries("/lab/app-shell/notebook/day", premium, dataset);
    return withLabQueries(`/lab/app-shell/notebook/day?day=${encodeURIComponent(d)}`, premium, dataset);
  }
  if (liveHref.startsWith("/notebook/recap/")) {
    const d = liveHref.slice("/notebook/recap/".length);
    if (d === "2026-11-18") return withLabQueries("/lab/app-shell/notebook/recap", premium, dataset);
    return withLabQueries(`/lab/app-shell/notebook/recap?day=${encodeURIComponent(d)}`, premium, dataset);
  }
  if (liveHref === "/notebook/templates") return withLabQueries("/lab/app-shell/notebook/templates", premium, null);
  return withLabQueries("/lab/app-shell/notebook/trade", premium, dataset);
}

function folderLabelFor(key: string): string {
  if (key === "all") return "All notes";
  if (key === "favorites") return "Favorites";
  if (key === "trash") return "Trash";
  if (key === WEEKLY_FOLDER) return "Weekly reviews";
  return LAB_NB_FOLDERS.find((f) => f.id === key)?.name ?? "Notes";
}

interface SimTelemetryEntry {
  readonly noteId: string;
  readonly rev: number;
  readonly saveCount: number;
  readonly lastFavId: string;
  readonly lastFavRev: number;
}

const EMPTY_TELEMETRY: SimTelemetryEntry = { noteId: "", rev: 0, saveCount: 0, lastFavId: "", lastFavRev: 0 };

// In-memory SPA-session fixture store (survives `[view]` client-side route transitions; resets on page reload).
const createNotebookStore = () => createMemoryLabStore(
  createInitialLabStore(LAB_NB_FOLDERS, LAB_NB_NOTES, LAB_NOTEBOOK.notes),
);

// Keep edits within each preview across SPA navigation, including Templates round trips.
const stores = { default: createNotebookStore(), "1000": createNotebookStore(), "20000": createNotebookStore() };

// Resolve special fixtures without adding rows to the ordinary Trade Notes list.
const extraTrades = {
  missed: LAB_TRADE_MISSED,
  long: LAB_TRADE_LONG,
  "no-r": LAB_TRADE_NO_R,
  discretionary: LAB_TRADE_DISCRETIONARY,
  sample: LAB_TRADE_SAMPLE,
};

function LabNotebookInner({ view }: { view: LabNotebookView }) {
  const premium = useLabPremiumPreview();
  const searchParams = useSearchParams();
  const saveParam = searchParams.get("save");
  const folderParam = searchParams.get("folder");
  const requestedTrade = searchParams.get("trade");
  const extraState = Object.entries(extraTrades).find(([, trade]) => trade.id === requestedTrade)?.[0];
  const tradeParam = extraState ? null : requestedTrade;
  const stateParam = requestedTrade ? extraState : searchParams.get("state");
  const noteParam = searchParams.get("note");
  const dayParam = searchParams.get("day");
  const simParam = searchParams.get("sim");
  const datasetRaw = searchParams.get("dataset");
  const datasetParam: "1000" | "20000" | null =
    premium && (datasetRaw === "1000" || datasetRaw === "20000") ? datasetRaw : null;
  const store = stores[datasetParam ?? "default"];
  const summaryOpen = searchParams.get("summary") === "open";

  // Opt-in large-folder dataset for N-3 benchmarks (never allocated on standard previews).
  const baseNotebookData = useMemo<NotebookData>(
    () => (datasetParam ? buildLargeLabNotebook(Number(datasetParam) as 1000 | 20000) : LAB_NOTEBOOK),
    [datasetParam],
  );

  // F1 & F2: Single authoritative in-memory fixture store shared by navigation and document panes.
  // Survives `[view]` SPA route transitions (`trade` -> `note?note=<id>`) without browser storage,
  // and keeps the 20,000-row `trades` reference untouched on note saves.
  const storeSnapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  const simFolders = storeSnapshot.folders;
  const simNotesById = storeSnapshot.notesById;
  const deletedNoteIds = storeSnapshot.deletedNoteIds;
  const [simTelemetryByKey, setSimTelemetryByKey] = useState<Readonly<Record<string, SimTelemetryEntry>>>({});
  const [simNotice, setSimNotice] = useState<string | null>(null);
  const failedOnceKeysRef = useRef<Set<string>>(new Set());

  // R2: Authoritatively register opt-in synthetic dataset notes into store once per dataset
  // (respecting permanent deletion tombstones and preserving the 20,000-row trades reference).
  useEffect(() => {
    if (!premium || !datasetParam) return;
    store.update((prev) => registerLabNotes(prev, baseNotebookData.notes));
  }, [premium, datasetParam, baseNotebookData.notes, store]);

  const notebookData = useMemo<NotebookData>(() => {
    if (!premium) return LAB_NOTEBOOK;
    return {
      ...baseNotebookData,
      folders: simFolders,
      noteTrades: [...baseNotebookData.noteTrades, ...Object.values(extraTrades)],
      notes: deriveNotebookDataNotes(simNotesById),
    };
  }, [premium, baseNotebookData, simFolders, simNotesById]);

  // Resolve the active trade row & gradeState first so telemetry and save isolation know the active key.
  let activeTrade = LAB_TRADE_16;
  let baseTradeNote: OpenNote | null = LAB_NB_NOTES[0]!;
  let activeGradeState: TradeGradeState = {
    kind: "loaded",
    trade: labLiveTrade("16-nov")!,
    gradeHref: withPremiumQuery("/lab/grade", premium),
    modelHref: withPremiumQuery("/lab/models/slq", premium),
  };

  if (premium && view === "trade") {
    if (tradeParam) {
      const matched = notebookData.trades.find((t) => t.id === tradeParam);
      if (matched) {
        activeTrade = matched;
        const syntheticNote = notebookData.notes.find((n) => n.tradeId === matched.id);
        baseTradeNote =
          matched.id === LAB_TRADE_16.id
            ? LAB_NB_NOTES[0]!
            : syntheticNote
              ? {
                  id: syntheticNote.id,
                  folderId: syntheticNote.folderId,
                  tradeId: matched.id,
                  sessionId: null,
                  title: syntheticNote.title,
                  body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: syntheticNote.text }] }] },
                  favorite: syntheticNote.favorite,
                  trashedAt: syntheticNote.trashedAt,
                  rev: syntheticNote.rev,
                }
              : null;
        const slug = labTradeSlugOf(matched.id);
        const matchedLive = slug ? labLiveTrade(slug) : null;
        activeGradeState = matchedLive
          ? {
              kind: "loaded",
              trade: matchedLive,
              gradeHref: withPremiumQuery("/lab/grade", true),
              modelHref: matchedLive.modelSlug ? withPremiumQuery(`/lab/models/${matchedLive.modelSlug}`, true) : null,
            }
          : { kind: "ungraded", accountActive: true, gradeHref: withPremiumQuery("/lab/grade", true) };
      }
    } else if (stateParam === "aplus") {
      activeTrade = LAB_TRADE_17;
      baseTradeNote = LAB_VARIANT_TRADE_NOTES.aplus;
      const live17 = labLiveTrade("17-nov")!;
      activeGradeState = {
        kind: "loaded",
        trade: live17,
        gradeHref: withPremiumQuery("/lab/grade", true),
        modelHref: live17.modelSlug ? withPremiumQuery(`/lab/models/${live17.modelSlug}`, true) : null,
      };
    } else if (stateParam === "unavailable") {
      // Previously graded 16 Nov trade whose grade details failed to load (F1).
      activeTrade = LAB_TRADE_16;
      activeGradeState = { kind: "unavailable" };
    } else if (stateParam === "missed") {
      activeTrade = LAB_TRADE_MISSED;
      baseTradeNote = LAB_VARIANT_TRADE_NOTES.missed;
      activeGradeState = { kind: "missed" };
    } else if (stateParam === "no-r") {
      activeTrade = LAB_TRADE_NO_R;
      baseTradeNote = null;
      activeGradeState = { kind: "ungraded", accountActive: true, gradeHref: withPremiumQuery("/lab/grade", true) };
    } else if (stateParam === "breakeven") {
      activeTrade = LAB_TRADE_BE;
      baseTradeNote = LAB_VARIANT_TRADE_NOTES.breakeven;
      const beSlug = labTradeSlugOf(LAB_TRADE_BE.id);
      const beLive = beSlug ? labLiveTrade(beSlug) : null;
      activeGradeState = beLive
        ? {
            kind: "loaded",
            trade: beLive,
            gradeHref: withPremiumQuery("/lab/grade", true),
            modelHref: beLive.modelSlug ? withPremiumQuery(`/lab/models/${beLive.modelSlug}`, true) : null,
          }
        : { kind: "ungraded", accountActive: true, gradeHref: withPremiumQuery("/lab/grade", true) };
    } else if (stateParam === "discretionary") {
      activeTrade = LAB_TRADE_DISCRETIONARY;
      baseTradeNote = null;
      const baseLive = labLiveTrade("16-nov")!;
      activeGradeState = {
        kind: "loaded",
        trade: {
          ...baseLive,
          discretionary: true,
          grade: baseLive.grade
            ? {
                ...baseLive.grade,
                verdict: "discretionary",
                view: baseLive.grade.view ? { ...baseLive.grade.view, stored: { ...baseLive.grade.view.stored, verdict: "discretionary", aPlus: false } } : null,
              }
            : null,
        },
        gradeHref: withPremiumQuery("/lab/grade", true),
        modelHref: withPremiumQuery("/lab/models/slq", true),
      };
    } else if (stateParam === "archived") {
      const baseLive = labLiveTrade("16-nov")!;
      activeGradeState = {
        kind: "loaded",
        trade: { ...baseLive, accountActive: false },
        gradeHref: withPremiumQuery("/lab/grade", true),
        modelHref: withPremiumQuery("/lab/models/slq", true),
      };
    } else if (stateParam === "sample") {
      activeTrade = LAB_TRADE_SAMPLE;
      baseTradeNote = null;
      activeGradeState = { kind: "unavailable" };
    } else if (stateParam === "long") {
      activeTrade = LAB_TRADE_LONG;
      baseTradeNote = LAB_VARIANT_TRADE_NOTES.long;
    }
  }

  const currentScopeKey =
    view === "trade-empty"
      ? `trade:${LAB_TRADE_19.id}`
      : view === "trade"
        ? `trade:${activeTrade.id}`
        : view === "note" && noteParam
          ? `note:${noteParam}`
          : `view:${view}`;

  const simulatedSaveNote: SaveNoteAction = useCallback(
    async (id, rev, input) => {
      const scopeKey = input.tradeId ? `trade:${input.tradeId}` : `note:${id}`;
      if (saveParam === "fail-once" && !failedOnceKeysRef.current.has(scopeKey)) {
        failedOnceKeysRef.current.add(scopeKey);
        throw new Error("Simulated transient network error");
      }
      if (saveParam === "slow") {
        await new Promise((r) => setTimeout(r, 900));
      }
      if (saveParam === "error") {
        throw new Error("Simulated network error");
      }
      if (saveParam === "conflict") {
        // Surface the competing revision with its original fixture body, never the submitted text.
        store.update((prev) => {
          const row = prev.notesById[id];
          if (!row) return prev;
          return { ...prev, notesById: { ...prev.notesById, [id]: { ...row, note: { ...row.note, rev: rev + 1 } } } };
        });
        return { ok: false as const, message: "This note was changed elsewhere. Reload to see the latest version.", conflict: true };
      }
      // R1: Refuse to silently reassign an existing note ID to a different trade.
      const existingNote = store.getSnapshot().notesById[id]?.note;
      if (existingNote?.tradeId && input.tradeId && existingNote.tradeId !== input.tradeId) {
        return { ok: false as const, message: "Conflicting trade note identity." };
      }
      const nextRev = rev + 1;
      setSimTelemetryByKey((prev) => {
        const cur = prev[scopeKey] ?? EMPTY_TELEMETRY;
        return { ...prev, [scopeKey]: { ...cur, noteId: id, rev: nextRev, saveCount: cur.saveCount + 1 } };
      });
      store.update((prev) => ({
        ...prev,
        notesById: upsertLabNote(prev.notesById, {
          id,
          folderId: input.folderId,
          tradeId: input.tradeId,
          sessionId: input.sessionId,
          title: input.title,
          body: input.body,
          rev: nextRev,
          updatedAt: new Date().toISOString(),
        }),
      }));
      return { ok: true as const, rev: nextRev };
    },
    [saveParam, store],
  );

  const noteActions = useMemo<NoteActions>(
    () =>
      premium
        ? {
            saveNote: simulatedSaveNote,
            setFavorite: async (id, fav, rev) => {
              const variantSeed = Object.values(LAB_VARIANT_TRADE_NOTES).find((v) => v.id === id) ?? null;
              const snap = store.getSnapshot();
              const existing = snap.notesById[id]?.note ?? (!(id in snap.deletedNoteIds) ? variantSeed : null);
              if (!existing) {
                return { ok: false as const, message: "This note is no longer available." };
              }
              const nextRev = rev + 1;
              setSimTelemetryByKey((prev) => {
                const cur = prev[currentScopeKey] ?? EMPTY_TELEMETRY;
                return { ...prev, [currentScopeKey]: { ...cur, rev: nextRev, lastFavId: id, lastFavRev: rev } };
              });
              store.update((prev) => {
                const rec = prev.notesById[id] ?? (variantSeed ? { note: variantSeed, updatedAt: new Date().toISOString() } : null);
                if (!rec) return prev;
                return {
                  ...prev,
                  notesById: {
                    ...prev.notesById,
                    [id]: { ...rec, note: { ...rec.note, favorite: fav, rev: nextRev } },
                  },
                };
              });
              setSimNotice(fav ? "Simulated: added to Favorites (lab only)." : "Simulated: removed from Favorites (lab only).");
              return { ok: true as const, rev: nextRev };
            },
            setTrashed: async (id, trashed, rev) => {
              const variantSeed = Object.values(LAB_VARIANT_TRADE_NOTES).find((v) => v.id === id) ?? null;
              const snap = store.getSnapshot();
              const existing = snap.notesById[id]?.note ?? (!(id in snap.deletedNoteIds) ? variantSeed : null);
              if (!existing) {
                return { ok: false as const, message: "This note is no longer available." };
              }
              const nextRev = rev + 1;
              store.update((prev) => {
                const rec = prev.notesById[id] ?? (variantSeed ? { note: variantSeed, updatedAt: new Date().toISOString() } : null);
                if (!rec) return prev;
                return {
                  ...prev,
                  notesById: {
                    ...prev.notesById,
                    [id]: {
                      ...rec,
                      note: { ...rec.note, trashedAt: trashed ? new Date().toISOString() : null, rev: nextRev },
                    },
                  },
                };
              });
              setSimNotice(trashed ? "Simulated: moved to Trash (lab only)." : "Simulated: restored from Trash (lab only).");
              return { ok: true as const, rev: nextRev };
            },
            deleteNote: async (id, rev) => {
              const snap = store.getSnapshot();
              if (!(id in snap.notesById)) {
                return { ok: false as const, message: "This note is no longer available." };
              }
              store.update((prev) => {
                const nextNotes = { ...prev.notesById };
                delete nextNotes[id];
                return {
                  ...prev,
                  notesById: nextNotes,
                  deletedNoteIds: { ...prev.deletedNoteIds, [id]: true },
                };
              });
              setSimNotice("Simulated: deleted note for good (lab only).");
              return ok(id, rev);
            },
          }
        : DEFAULT_NOTE_ACTIONS,
    [premium, simulatedSaveNote, currentScopeKey, store],
  );

  const folderActions = useMemo<FolderActions>(
    () =>
      premium
        ? {
            createFolder: async (rawName) => {
              const name = rawName.trim();
              if (!name) return { ok: false as const, message: "Enter a folder name." };
              let newId = "";
              store.update((prev) => {
                const nextSeq = prev.seq + 1;
                newId = `00000000-0000-4000-a000-${String(nextSeq).padStart(12, "0")}`;
                return {
                  ...prev,
                  seq: nextSeq,
                  folders: [
                    ...prev.folders,
                    { id: newId, name, kind: "custom", sort: prev.folders.length + 1, defaultTemplateId: null, rev: 1 },
                  ],
                };
              });
              setSimNotice(`Simulated: added folder “${name}” (lab only).`);
              return { ok: true as const, id: newId };
            },
            createNote: async (folderId) => {
              let newId = "";
              const nowIso = new Date().toISOString();
              store.update((prev) => {
                const nextSeq = prev.seq + 1;
                newId = `00000000-0000-4000-a000-${String(nextSeq).padStart(12, "0")}`;
                return {
                  ...prev,
                  seq: nextSeq,
                  notesById: upsertLabNote(prev.notesById, {
                    id: newId,
                    folderId,
                    tradeId: null,
                    sessionId: null,
                    title: "",
                    body: { type: "doc", content: [{ type: "paragraph" }] },
                    rev: 1,
                    updatedAt: nowIso,
                  }),
                };
              });
              setSimNotice("Simulated: created a new note (lab only).");
              return { ok: true as const, id: newId };
            },
            saveFolder: async (id, rev, input) => {
              const name = input.name.trim();
              if (!name) return { ok: false as const, message: "Enter a folder name." };
              store.update((prev) => ({
                ...prev,
                folders: prev.folders.map((f) => (f.id === id ? { ...f, name, rev: rev + 1 } : f)),
              }));
              setSimNotice(`Simulated: renamed folder to “${name}” (lab only).`);
              return { ok: true as const, rev: rev + 1 };
            },
            deleteFolder: async (id, rev) => {
              const freeId = LAB_NB_FOLDERS.find((f) => f.kind === "free")!.id;
              store.update((prev) => {
                const nextNotes: Record<string, LabNoteRecord> = {};
                for (const [noteId, rec] of Object.entries(prev.notesById)) {
                  nextNotes[noteId] =
                    rec.note.folderId === id
                      ? { ...rec, note: { ...rec.note, folderId: freeId } }
                      : rec;
                }
                return {
                  ...prev,
                  folders: prev.folders.filter((f) => f.id !== id),
                  notesById: nextNotes,
                };
              });
              setSimNotice("Simulated: deleted folder and moved its notes to My notes (lab only).");
              return { ok: true as const, rev: rev + 1 };
            },
            emptyTrash: async () => {
              store.update((prev) => {
                const nextNotes: Record<string, LabNoteRecord> = {};
                const nextDeleted: Record<string, true> = { ...prev.deletedNoteIds };
                for (const [noteId, rec] of Object.entries(prev.notesById)) {
                  if (rec.note.trashedAt) {
                    nextDeleted[noteId] = true;
                  } else {
                    nextNotes[noteId] = rec;
                  }
                }
                return { ...prev, notesById: nextNotes, deletedNoteIds: nextDeleted };
              });
              setSimNotice("Simulated: emptied Trash (lab only).");
              return { ok: true as const, rev: 1 };
            },
          }
        : FOLDER_ACTIONS,
    [premium, store],
  );

  const labLinks = useMemo<NotePaneLinks | undefined>(
    () =>
      premium
        ? {
            // R1: Authoritative fixture trade-detail destination via LAB_LIST_SLUG (never falls back to 16 Nov).
            tradeDetails: (tradeId) => {
              const slug = labTradeSlugOf(tradeId === LAB_TRADE_LONG.id ? LAB_TRADE_16.id : tradeId);
              return slug ? withPremiumQuery(`/lab/app-shell/trade/${slug}`, true) : withPremiumQuery("/lab/app-shell/trades/day", true);
            },
            tradesDay: (d) => withPremiumQuery(`/lab/app-shell/trades/day#day-${d}`, true),
            today: withPremiumQuery("/lab/app-shell/day", true),
            dayJournal: (d) =>
              withPremiumQuery(d === "2026-11-19" ? "/lab/app-shell/notebook/day" : `/lab/app-shell/notebook/day?day=${encodeURIComponent(d)}`, true),
            dayRecap: (d) =>
              withPremiumQuery(d === "2026-11-18" ? "/lab/app-shell/notebook/recap" : `/lab/app-shell/notebook/recap?day=${encodeURIComponent(d)}`, true),
            afterDelete: () => setSimNotice("Simulated: note removed from Trash (stayed in lab preview)."),
            resolve: (liveHref) => resolveLabNotebookHref(liveHref, true, datasetParam),
          }
        : undefined,
    [premium, datasetParam],
  );

  const resolveHref = useCallback((liveHref: string) => resolveLabNotebookHref(liveHref, premium, datasetParam), [premium, datasetParam]);

  const options = [FTMO_ACCOUNT].map(toSelectorAccount);
  const selector = <AccountSelector accounts={options} value="all" placement="header" />;
  const header = (title: string) => (
    <PageHeader
      title={title}
      icon={premium && title === "Notebook" ? <NotebookPen /> : undefined}
      soon
      dateRange=""
      account={title === "Templates" ? null : selector}
      viewMode={title === "Templates" ? null : <ViewModeSwitch currency="USD" />}
    />
  );

  if (view === "templates") {
    return (
      <AppShell active="notebook" variant="app" now={LAB_NOW}>
        <div className="flex flex-col gap-6">
          {header("Templates")}
          {premium ? (
            <div className="mx-auto w-full max-w-4xl">
              <Link
                href={withPremiumQuery("/lab/app-shell/notebook/trade", true) as Route}
                className="type-label inline-flex min-h-10 items-center gap-1.5 rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 pointer-coarse:min-h-11"
              >
                <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" />
                Back to Notebook
              </Link>
            </div>
          ) : null}
          <TemplatesManager templates={LAB_NOTEBOOK.templates} offers={LAB_NOTEBOOK.offers} folders={LAB_NOTEBOOK.folders} actions={TEMPLATE_ACTIONS} />
        </div>
      </AppShell>
    );
  }

  const emptyTradeGradeState: TradeGradeState = {
    kind: "ungraded",
    accountActive: true,
    gradeHref: withPremiumQuery("/lab/grade", premium),
  };

  const resolvedDayEntry: JournalDayFull =
    premium && dayParam && dayParam !== "2026-11-19"
      ? { day: dayParam, plan: null, planFirstSavedAt: null, mood: null, sleep: null, confidence: null, note: null, tomorrow: null, closedAt: `${dayParam}T17:30:00Z`, rev: 1 }
      : LAB_DAY_19;
  const resolvedRecapEntry: JournalDayFull =
    premium && dayParam && dayParam !== "2026-11-18"
      ? { day: dayParam, plan: null, planFirstSavedAt: null, mood: null, sleep: null, confidence: null, note: null, tomorrow: null, closedAt: `${dayParam}T17:30:00Z`, rev: 1 }
      : LAB_DAY_18;

  // F1, F2, R1 & R2: Resolve every trade note and personal note from the single authoritative fixture store.
  const variantNote = Object.values(LAB_VARIANT_TRADE_NOTES).find(
    (note) => note === baseTradeNote && note.tradeId === activeTrade.id,
  );
  const resolvedActiveTradeNote = premium
    ? findLabTradeNote(simNotesById, activeTrade.id) ??
      (variantNote && !(variantNote.id in deletedNoteIds) ? variantNote : null)
    : baseTradeNote;
  const resolvedEmptyTradeNote = premium ? findLabTradeNote(simNotesById, LAB_TRADE_19.id) : null;

  const targetOwnNoteId = premium && noteParam ? noteParam : LAB_NB_NOTES[1]!.id;
  const resolvedOwnNote = premium ? (simNotesById[targetOwnNoteId]?.note ?? null) : LAB_NB_NOTES[1]!;
  const resolvedTrashNote = premium ? (simNotesById[LAB_NB_NOTES[2]!.id]?.note ?? null) : LAB_NB_NOTES[2]!;
  const resolvedSessionNote = premium ? (simNotesById[LAB_NB_NOTES[3]!.id]?.note ?? null) : LAB_NB_NOTES[3]!;

  const unavailablePane = (
    <div role="status" className="flex flex-col gap-3 py-6">
      <h2 id="note-title" className="type-section-title">
        Note unavailable
      </h2>
      <p className="type-body text-muted-foreground">
        This simulated lab note no longer exists in the current fixture session.
      </p>
      <Link
        href={withLabQueries("/lab/app-shell/notebook/trade", premium, datasetParam) as Route}
        className="type-label inline-flex items-center gap-1.5 self-start text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" />
        Return to Trade Notes
      </Link>
    </div>
  );

  const frame: Record<Exclude<LabNotebookView, "templates">, { view: NotebookView; pane: React.ReactNode }> = {
    trade: {
      view: { kind: "trade", id: premium && tradeParam ? tradeParam : activeTrade.id },
      pane: premium && tradeParam && activeTrade.id !== tradeParam ? unavailablePane : (
        <TradeNotePane
          key={activeTrade.id}
          trade={activeTrade}
          currency="USD"
          timeZone="Europe/London"
          note={resolvedActiveTradeNote}
          folderId={tradeFolder.id}
          templates={LAB_NOTEBOOK.templates}
          defaultTemplateId={tradeFolder.defaultTemplateId}
          actions={noteActions}
          grade={<GradeSummaryBar trade={labLiveTrade("16-nov")!} gradeHref="/lab/grade" modelHref="/lab/models/slq" />}
          premium={premium}
          gradeState={activeGradeState}
          links={labLinks}
          initialSummaryExpanded={summaryOpen}
        />
      ),
    },
    "trade-empty": {
      view: { kind: "trade", id: LAB_TRADE_19.id },
      pane: (
        <TradeNotePane
          key={LAB_TRADE_19.id}
          trade={LAB_TRADE_19}
          currency="USD"
          timeZone="Europe/London"
          note={resolvedEmptyTradeNote}
          folderId={tradeFolder.id}
          templates={LAB_NOTEBOOK.templates}
          defaultTemplateId={null}
          actions={noteActions}
          premium={premium}
          gradeState={emptyTradeGradeState}
          links={labLinks}
          initialSummaryExpanded={summaryOpen}
        />
      ),
    },
    note: resolvedOwnNote
      ? {
          view: { kind: "note", id: resolvedOwnNote.id },
          pane: (
            <OwnNotePane
              key={resolvedOwnNote.id}
              note={resolvedOwnNote}
              folders={notebookData.folders}
              templates={LAB_NOTEBOOK.templates}
              actions={noteActions}
              premium={premium}
              links={labLinks}
            />
          ),
        }
      : {
          view: { kind: "folder", key: "all" },
          pane: unavailablePane,
        },
    session: resolvedSessionNote
      ? {
          view: { kind: "note", id: resolvedSessionNote.id },
          pane: (
            <OwnNotePane
              key={resolvedSessionNote.id}
              note={resolvedSessionNote}
              folders={notebookData.folders}
              templates={LAB_NOTEBOOK.templates}
              actions={noteActions}
              sessionHref={withPremiumQuery("/lab/app-shell/backtest/mar", premium)}
              premium={premium}
              links={labLinks}
            />
          ),
        }
      : {
          view: { kind: "folder", key: LAB_NB_FOLDERS[4]!.id },
          pane: unavailablePane,
        },
    trash: resolvedTrashNote
      ? {
          view: { kind: "note", id: resolvedTrashNote.id },
          pane: (
            <OwnNotePane
              key={resolvedTrashNote.id}
              note={resolvedTrashNote}
              folders={notebookData.folders}
              templates={LAB_NOTEBOOK.templates}
              actions={noteActions}
              premium={premium}
              links={labLinks}
            />
          ),
        }
      : {
          view: { kind: "folder", key: "trash" },
          pane: unavailablePane,
        },
    day: {
      view: { kind: "day", day: resolvedDayEntry.day },
      pane: (
        <DayPane
          entry={resolvedDayEntry}
          today="2026-11-19"
          trades={ofDay(resolvedDayEntry.day)}
          templates={LAB_NOTEBOOK.templates}
          defaultTemplateId={dayFolder.defaultTemplateId}
          saveDay={saveDay}
          noSettings={false}
          breakevenR={LAB_NOTEBOOK.dayBreakevenR}
          premium={premium}
          links={labLinks}
        />
      ),
    },
    weekly: {
      view: { kind: "folder", key: WEEKLY_FOLDER },
      pane: <NoNoteOpen empty={false} folderName="Weekly reviews" />,
    },
    recap: {
      view: { kind: "recap", day: resolvedRecapEntry.day },
      pane: (
        <RecapPane
          entry={resolvedRecapEntry}
          today="2026-11-19"
          trades={ofDay(resolvedRecapEntry.day)}
          breakevenR={LAB_NOTEBOOK.dayBreakevenR}
          premium={premium}
          links={labLinks}
        />
      ),
    },
  };

  // F2: When `?folder=<key>` is active in premium preview, show the actual folder + NoteList (hasOpenNote = false).
  const isFolderListView = premium && Boolean(folderParam);
  const f = isFolderListView
    ? {
        view: { kind: "folder", key: folderParam! } as NotebookView,
        pane: <NoNoteOpen empty={false} folderName={folderLabelFor(folderParam!)} />,
      }
    : frame[view];

  const activeTelemetry = simTelemetryByKey[currentScopeKey] ?? EMPTY_TELEMETRY;

  return (
    <AttachmentBackendProvider backend={LAB_FILES}>
      <AppShell active="notebook" variant="app" now={LAB_NOW} headerAccount={selector}>
        <div
          className="flex flex-col gap-6"
          data-sim-scope={currentScopeKey}
          data-sim-note-id={activeTelemetry.noteId || undefined}
          data-sim-rev={activeTelemetry.rev || undefined}
          data-sim-save-count={activeTelemetry.saveCount || undefined}
          data-sim-last-fav-id={activeTelemetry.lastFavId || undefined}
          data-sim-last-fav-rev={activeTelemetry.lastFavRev || undefined}
        >
          {header("Notebook")}
          {simNotice || simParam === "created" ? (
            <p role="status" aria-live="polite" className="type-label rounded-md border border-hairline bg-raised px-3 py-2 text-muted-foreground">
              {simNotice ?? "Simulated: new note/folder stays in lab preview without writing to the database."}
            </p>
          ) : null}
          <NotebookFrame
            data={notebookData}
            view={f.view}
            actions={folderActions}
            templatesHref={withPremiumQuery("/lab/app-shell/notebook/templates", premium)}
            premiumDocument={premium}
            unifiedNavigation={premium}
            resolveHref={premium ? resolveHref : undefined}
          >
            {f.pane}
          </NotebookFrame>
        </div>
      </AppShell>
    </AttachmentBackendProvider>
  );
}

export function LabNotebook({ view }: { view: LabNotebookView }) {
  return (
    <Suspense fallback={null}>
      <LabNotebookInner view={view} />
    </Suspense>
  );
}
