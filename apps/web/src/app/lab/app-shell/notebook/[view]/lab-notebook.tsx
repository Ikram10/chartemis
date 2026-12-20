"use client";

import { ArrowLeft, NotebookPen } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useMemo, useRef, useState } from "react";
import { AccountSelector } from "@/components/accounts/account-selector";
import { AttachmentBackendProvider } from "@/components/attachments/backend-context";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { NotebookFrame, WEEKLY_FOLDER, type FolderActions, type NotebookView } from "@/components/notebook/live-notebook";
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
  LAB_LONG_TRADE_BODY,
  LAB_NB_FOLDERS,
  LAB_NB_NOTES,
  LAB_NOTEBOOK,
  LAB_TRADE_16,
  LAB_TRADE_17,
  LAB_TRADE_19,
  LAB_TRADE_BE,
  LAB_TRADE_DISCRETIONARY,
  LAB_TRADE_MISSED,
  LAB_TRADE_NO_R,
  LAB_TRADE_SAMPLE,
  labTradeSlugOf,
  type LabNotebookView,
} from "@/lab/app-shell-notebook";
import { labLiveTrade } from "@/lab/app-shell-trade";
import { LAB_ATTACHMENTS } from "@/lab/lab-attachments";
import { FTMO_ACCOUNT, toSelectorAccount } from "@/lab/settings-data";
import type { JournalDayFull, NotebookData, NoteFolder, OpenNote } from "@/lib/notebook/data";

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
    return withLabQueries("/lab/app-shell/notebook/note?sim=created", premium, dataset);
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

function LabNotebookInner({ view }: { view: LabNotebookView }) {
  const premium = useLabPremiumPreview();
  const searchParams = useSearchParams();
  const stateParam = searchParams.get("state");
  const saveParam = searchParams.get("save");
  const folderParam = searchParams.get("folder");
  const tradeParam = searchParams.get("trade");
  const dayParam = searchParams.get("day");
  const simParam = searchParams.get("sim");
  const datasetRaw = searchParams.get("dataset");
  const datasetParam: "1000" | "20000" | null =
    premium && (datasetRaw === "1000" || datasetRaw === "20000") ? datasetRaw : null;
  const summaryOpen = searchParams.get("summary") === "open";

  // Opt-in large-folder dataset for N-3 benchmarks (never allocated on standard previews).
  const baseNotebookData = useMemo<NotebookData>(
    () => (datasetParam ? buildLargeLabNotebook(Number(datasetParam) as 1000 | 20000) : LAB_NOTEBOOK),
    [datasetParam],
  );

  // S3B local simulated folder & note state (fixture-only, zero DB writes).
  const [simFolders, setSimFolders] = useState<readonly NoteFolder[]>(LAB_NB_FOLDERS);
  const [simExtraNotes, setSimExtraNotes] = useState<readonly NotebookData["notes"][number][]>([]);
  const [simFavOverrides, setSimFavOverrides] = useState<Readonly<Record<string, boolean>>>({});
  const [simTrashedOverrides, setSimTrashedOverrides] = useState<Readonly<Record<string, string | null>>>({});
  const [simDeletedNoteIds, setSimDeletedNoteIds] = useState<readonly string[]>([]);
  const [simMovedFolders, setSimMovedFolders] = useState<Readonly<Record<string, string>>>({});
  const simSeqRef = useRef(100);

  const notebookData = useMemo<NotebookData>(() => {
    if (!premium) return LAB_NOTEBOOK;
    const deletedSet = new Set(simDeletedNoteIds);
    const notes = [...baseNotebookData.notes, ...simExtraNotes]
      .filter((n) => !deletedSet.has(n.id))
      .map((n) => ({
        ...n,
        folderId: simMovedFolders[n.id] ?? n.folderId,
        favorite: n.id in simFavOverrides ? simFavOverrides[n.id]! : n.favorite,
        trashedAt: n.id in simTrashedOverrides ? simTrashedOverrides[n.id]! : n.trashedAt,
      }));
    return { ...baseNotebookData, folders: simFolders, notes };
  }, [premium, baseNotebookData, simFolders, simExtraNotes, simFavOverrides, simTrashedOverrides, simDeletedNoteIds, simMovedFolders]);

  // R2: Per-trade simulated notes & telemetry so unwritten trade notes work across all trade views
  // without state leaking between trades or delayed saves overwriting a newly selected trade.
  const [simulatedTradeNotes, setSimulatedTradeNotes] = useState<Readonly<Record<string, OpenNote>>>({});
  const [simTelemetryByKey, setSimTelemetryByKey] = useState<Readonly<Record<string, SimTelemetryEntry>>>({});
  const [simNotice, setSimNotice] = useState<string | null>(null);
  const failedOnceKeysRef = useRef<Set<string>>(new Set());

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
      baseTradeNote = { ...LAB_NB_NOTES[0]!, tradeId: LAB_TRADE_17.id };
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
      baseTradeNote = { ...LAB_NB_NOTES[0]!, tradeId: LAB_TRADE_MISSED.id };
      activeGradeState = { kind: "missed" };
    } else if (stateParam === "no-r") {
      activeTrade = LAB_TRADE_NO_R;
      activeGradeState = { kind: "ungraded", accountActive: true, gradeHref: withPremiumQuery("/lab/grade", true) };
    } else if (stateParam === "breakeven") {
      activeTrade = LAB_TRADE_BE;
      baseTradeNote = { ...LAB_NB_NOTES[0]!, tradeId: LAB_TRADE_BE.id };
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
      activeGradeState = { kind: "unavailable" };
    } else if (stateParam === "long") {
      baseTradeNote = { ...LAB_NB_NOTES[0]!, body: LAB_LONG_TRADE_BODY };
    }
  }

  const currentScopeKey =
    view === "trade-empty"
      ? `trade:${LAB_TRADE_19.id}`
      : view === "trade"
        ? `trade:${activeTrade.id}`
        : `view:${view}`;

  const simulatedSaveNote: SaveNoteAction = useCallback(
    async (id, rev, input) => {
      const scopeKey = input.tradeId ? `trade:${input.tradeId}` : currentScopeKey;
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
        return { ok: false as const, message: "This note was changed elsewhere. Reload to see the latest version.", conflict: true };
      }
      const nextRev = rev + 1;
      setSimTelemetryByKey((prev) => {
        const cur = prev[scopeKey] ?? EMPTY_TELEMETRY;
        return { ...prev, [scopeKey]: { ...cur, noteId: id, rev: nextRev, saveCount: cur.saveCount + 1 } };
      });
      if (input.tradeId) {
        const targetTradeId = input.tradeId;
        setSimulatedTradeNotes((prev) => {
          const existing = prev[targetTradeId];
          return {
            ...prev,
            [targetTradeId]: {
              id: existing?.id ?? id,
              folderId: input.folderId,
              tradeId: targetTradeId,
              sessionId: null,
              title: input.title,
              body: input.body,
              favorite: existing?.favorite ?? false,
              trashedAt: null,
              rev: nextRev,
            },
          };
        });
      }
      return { ok: true as const, rev: nextRev };
    },
    [saveParam, currentScopeKey],
  );

  const noteActions = useMemo<NoteActions>(
    () =>
      premium
        ? {
            saveNote: simulatedSaveNote,
            setFavorite: async (id, fav, rev) => {
              const nextRev = rev + 1;
              setSimTelemetryByKey((prev) => {
                const cur = prev[currentScopeKey] ?? EMPTY_TELEMETRY;
                return { ...prev, [currentScopeKey]: { ...cur, rev: nextRev, lastFavId: id, lastFavRev: rev } };
              });
              setSimulatedTradeNotes((prev) => {
                const match = Object.values(prev).find((n) => n.id === id);
                if (!match || !match.tradeId) return prev;
                return { ...prev, [match.tradeId]: { ...match, favorite: fav, rev: nextRev } };
              });
              setSimFavOverrides((prev) => ({ ...prev, [id]: fav }));
              setSimNotice(fav ? "Simulated: added to Favorites (lab only)." : "Simulated: removed from Favorites (lab only).");
              return { ok: true as const, rev: nextRev };
            },
            setTrashed: async (id, trashed, rev) => {
              setSimTrashedOverrides((prev) => ({
                ...prev,
                [id]: trashed ? "2026-11-19T12:00:00Z" : null,
              }));
              setSimNotice(trashed ? "Simulated: moved to Trash (lab only)." : "Simulated: restored from Trash (lab only).");
              return ok(id, rev);
            },
            deleteNote: async (id, rev) => {
              setSimDeletedNoteIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
              setSimNotice("Simulated: deleted note for good (lab only).");
              return ok(id, rev);
            },
          }
        : DEFAULT_NOTE_ACTIONS,
    [premium, simulatedSaveNote, currentScopeKey],
  );

  const folderActions = useMemo<FolderActions>(
    () =>
      premium
        ? {
            createFolder: async (rawName) => {
              const name = rawName.trim();
              if (!name) return { ok: false as const, message: "Enter a folder name." };
              simSeqRef.current += 1;
              const newId = `00000000-0000-4000-a000-${String(simSeqRef.current).padStart(12, "0")}`;
              setSimFolders((prev) => [
                ...prev,
                { id: newId, name, kind: "custom", sort: prev.length + 1, defaultTemplateId: null, rev: 1 },
              ]);
              setSimNotice(`Simulated: added folder “${name}” (lab only).`);
              return { ok: true as const, id: newId };
            },
            createNote: async (folderId) => {
              simSeqRef.current += 1;
              const newId = `00000000-0000-4000-a000-${String(simSeqRef.current).padStart(12, "0")}`;
              setSimExtraNotes((prev) => [
                {
                  id: newId,
                  folderId,
                  tradeId: null,
                  sessionId: null,
                  title: `New lab note #${simSeqRef.current - 100}`,
                  text: "Simulated draft created in lab preview.",
                  favorite: false,
                  trashedAt: null,
                  updatedAt: "2026-11-19T18:30:00Z",
                  rev: 1,
                },
                ...prev,
              ]);
              setSimNotice("Simulated: created a new note (lab only).");
              return { ok: true as const, id: newId };
            },
            saveFolder: async (id, rev, input) => {
              const name = input.name.trim();
              if (!name) return { ok: false as const, message: "Enter a folder name." };
              setSimFolders((prev) =>
                prev.map((f) => (f.id === id ? { ...f, name, rev: rev + 1 } : f)),
              );
              setSimNotice(`Simulated: renamed folder to “${name}” (lab only).`);
              return { ok: true as const, rev: rev + 1 };
            },
            deleteFolder: async (id, rev) => {
              const freeId = LAB_NB_FOLDERS.find((f) => f.kind === "free")!.id;
              setSimFolders((prev) => prev.filter((f) => f.id !== id));
              setSimMovedFolders((prev) => {
                const next = { ...prev };
                for (const n of [...baseNotebookData.notes, ...simExtraNotes]) {
                  if ((next[n.id] ?? n.folderId) === id) next[n.id] = freeId;
                }
                return next;
              });
              setSimNotice("Simulated: deleted folder and moved its notes to My notes (lab only).");
              return { ok: true as const, rev: rev + 1 };
            },
            emptyTrash: async () => {
              const trashedIds = notebookData.notes.filter((n) => n.trashedAt).map((n) => n.id);
              setSimDeletedNoteIds((prev) => [...new Set([...prev, ...trashedIds])]);
              setSimNotice("Simulated: emptied Trash (lab only).");
              return { ok: true as const, rev: 1 };
            },
          }
        : FOLDER_ACTIONS,
    [premium, baseNotebookData.notes, simExtraNotes, notebookData.notes],
  );

  const labLinks = useMemo<NotePaneLinks | undefined>(
    () =>
      premium
        ? {
            // R1: Authoritative fixture trade-detail destination via LAB_LIST_SLUG (never falls back to 16 Nov).
            tradeDetails: (tradeId) => {
              const slug = labTradeSlugOf(tradeId);
              return slug ? withPremiumQuery(`/lab/app-shell/trade/${slug}`, true) : withPremiumQuery("/lab/app-shell/trades/day", true);
            },
            tradesDay: (d) => withPremiumQuery(`/lab/app-shell/trades/day#day-${d}`, true),
            today: withPremiumQuery("/lab/app-shell/day", true),
            dayJournal: (d) =>
              withPremiumQuery(d === "2026-11-19" ? "/lab/app-shell/notebook/day" : `/lab/app-shell/notebook/day?day=${encodeURIComponent(d)}`, true),
            dayRecap: (d) =>
              withPremiumQuery(d === "2026-11-18" ? "/lab/app-shell/notebook/recap" : `/lab/app-shell/notebook/recap?day=${encodeURIComponent(d)}`, true),
            afterDelete: () => setSimNotice("Simulated: note removed from Trash (stayed in lab preview)."),
          }
        : undefined,
    [premium],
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

  // R2: Resolve per-trade simulated note for both `trade` (parameterised unwritten trades) and `trade-empty`.
  const resolvedActiveTradeNote = premium ? (simulatedTradeNotes[activeTrade.id] ?? baseTradeNote) : baseTradeNote;
  const resolvedEmptyTradeNote = premium ? (simulatedTradeNotes[LAB_TRADE_19.id] ?? null) : null;

  const frame: Record<Exclude<LabNotebookView, "templates">, { view: NotebookView; pane: React.ReactNode }> = {
    trade: {
      view: { kind: "trade", id: activeTrade.id },
      pane: (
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
    note: {
      view: { kind: "note", id: LAB_NB_NOTES[1]!.id },
      pane: (
        <OwnNotePane
          note={LAB_NB_NOTES[1]!}
          folders={notebookData.folders}
          templates={LAB_NOTEBOOK.templates}
          actions={noteActions}
          premium={premium}
          links={labLinks}
        />
      ),
    },
    session: {
      view: { kind: "note", id: LAB_NB_NOTES[3]!.id },
      pane: (
        <OwnNotePane
          note={LAB_NB_NOTES[3]!}
          folders={notebookData.folders}
          templates={LAB_NOTEBOOK.templates}
          actions={noteActions}
          sessionHref={withPremiumQuery("/lab/app-shell/backtest/mar", premium)}
          premium={premium}
          links={labLinks}
        />
      ),
    },
    trash: {
      view: { kind: "note", id: LAB_NB_NOTES[2]!.id },
      pane: (
        <OwnNotePane
          note={LAB_NB_NOTES[2]!}
          folders={notebookData.folders}
          templates={LAB_NOTEBOOK.templates}
          actions={noteActions}
          premium={premium}
          links={labLinks}
        />
      ),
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
