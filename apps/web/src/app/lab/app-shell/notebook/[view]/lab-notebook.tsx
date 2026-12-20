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
import type { JournalDayFull, OpenNote } from "@/lib/notebook/data";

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

function withPremiumQuery(path: string, premium: boolean): string {
  if (!premium) return path;
  const [base, hash] = path.split("#");
  const sep = base!.includes("?") ? "&" : "?";
  return `${base}${sep}design=premium${hash ? `#${hash}` : ""}`;
}

/**
 * Fixture-only href mapper (S3A / F2, F7 & R1):
 * - Maps folder destinations to `/lab/app-shell/notebook/trade?design=premium&folder=<key>` so mobile
 *   "Back to <Folder>" opens the real FolderTree + NoteList inside the existing NotebookFrame.
 * - Maps every fixture trade, note, day, recap, weekly review, and session to its exact fixture document
 *   without silently substituting an unrelated document or escaping into signed-in routes.
 */
function resolveLabNotebookHref(liveHref: string, premium: boolean): string {
  if (liveHref.startsWith("/lab/")) return withPremiumQuery(liveHref, premium);
  if (liveHref === "/notebook") return withPremiumQuery("/lab/app-shell/notebook/trade?folder=all", premium);
  if (liveHref.startsWith("/notebook/folder/")) {
    const key = liveHref.slice("/notebook/folder/".length);
    if (key === WEEKLY_FOLDER) return withPremiumQuery("/lab/app-shell/notebook/weekly", premium);
    return withPremiumQuery(`/lab/app-shell/notebook/trade?folder=${encodeURIComponent(key)}`, premium);
  }
  if (liveHref.startsWith("/notebook/trade/")) {
    const id = liveHref.slice("/notebook/trade/".length);
    if (id === LAB_TRADE_16.id) return withPremiumQuery("/lab/app-shell/notebook/trade", premium);
    if (id === LAB_TRADE_19.id) return withPremiumQuery("/lab/app-shell/notebook/trade-empty", premium);
    return withPremiumQuery(`/lab/app-shell/notebook/trade?trade=${encodeURIComponent(id)}`, premium);
  }
  if (liveHref.startsWith("/notebook/note/")) {
    const id = liveHref.slice("/notebook/note/".length);
    if (id === LAB_NB_NOTES[1]!.id) return withPremiumQuery("/lab/app-shell/notebook/note", premium);
    if (id === LAB_NB_NOTES[2]!.id) return withPremiumQuery("/lab/app-shell/notebook/trash", premium);
    if (id === LAB_NB_NOTES[3]!.id) return withPremiumQuery("/lab/app-shell/notebook/session", premium);
    return withPremiumQuery("/lab/app-shell/notebook/note?sim=created", premium);
  }
  if (liveHref.startsWith("/notebook/day/")) {
    const d = liveHref.slice("/notebook/day/".length);
    if (d === "2026-11-19") return withPremiumQuery("/lab/app-shell/notebook/day", premium);
    return withPremiumQuery(`/lab/app-shell/notebook/day?day=${encodeURIComponent(d)}`, premium);
  }
  if (liveHref.startsWith("/notebook/recap/")) {
    const d = liveHref.slice("/notebook/recap/".length);
    if (d === "2026-11-18") return withPremiumQuery("/lab/app-shell/notebook/recap", premium);
    return withPremiumQuery(`/lab/app-shell/notebook/recap?day=${encodeURIComponent(d)}`, premium);
  }
  if (liveHref === "/notebook/templates") return withPremiumQuery("/lab/app-shell/notebook/templates", premium);
  return withPremiumQuery("/lab/app-shell/notebook/trade", premium);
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
  const summaryOpen = searchParams.get("summary") === "open";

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
      const matched = LAB_NOTEBOOK.trades.find((t) => t.id === tradeParam);
      if (matched) {
        activeTrade = matched;
        baseTradeNote = matched.id === LAB_TRADE_16.id ? LAB_NB_NOTES[0]! : null;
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
              setSimNotice(fav ? "Simulated: added to Favorites (lab only)." : "Simulated: removed from Favorites (lab only).");
              return { ok: true as const, rev: nextRev };
            },
            setTrashed: async (id, trashed, rev) => {
              setSimNotice(trashed ? "Simulated: moved to Trash (lab only)." : "Simulated: restored from Trash (lab only).");
              return ok(id, rev);
            },
            deleteNote: async (id, rev) => {
              setSimNotice("Simulated: deleted note for good (lab only).");
              return ok(id, rev);
            },
          }
        : DEFAULT_NOTE_ACTIONS,
    [premium, simulatedSaveNote, currentScopeKey],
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

  const resolveHref = useCallback((liveHref: string) => resolveLabNotebookHref(liveHref, premium), [premium]);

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
          folders={LAB_NOTEBOOK.folders}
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
          folders={LAB_NOTEBOOK.folders}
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
          folders={LAB_NOTEBOOK.folders}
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
            data={LAB_NOTEBOOK}
            view={f.view}
            actions={FOLDER_ACTIONS}
            templatesHref={withPremiumQuery("/lab/app-shell/notebook/templates", premium)}
            premiumDocument={premium}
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
