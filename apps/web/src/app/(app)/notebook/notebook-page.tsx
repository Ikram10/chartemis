import "server-only";
import { NotebookPen } from "lucide-react";
import type { Route } from "next";
import { notFound, redirect, unstable_rethrow } from "next/navigation";
import { SaveIdentity } from "@/components/notebook/use-saved-doc";
import type { TradeGradeState } from "@/components/notebook/trade-summary";
import { requireUser } from "@/lib/auth/user";
import { loadLiveTrade } from "@/lib/trades/trade-page";
import { Suspense, type ReactNode } from "react";
import { AccountControl, UnitControl } from "@/components/accounts/header-controls";
import { NotebookFrame, type NotebookView } from "@/components/notebook/live-notebook";
import { dayOf, WEEKLY_FOLDER } from "@/components/notebook/shared";
import { DayPane, NoNoteOpen, OwnNotePane, RecapPane, TradeNotePane, type NoteActions } from "@/components/notebook/note-panes";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState, PanelSkeleton } from "@/components/states";
import { saveNotebookDay } from "@/lib/journal/actions";
import { createFolder, createNote, deleteFolder, deleteNote, emptyNoteTrash, findTradeNote, saveFolder, saveNote, setNoteFavorite, setNoteTrashed } from "@/lib/notebook/actions";
import { loadJournalDay, loadNote, loadNotebook, loadTradeNoteRow, type NotebookData } from "@/lib/notebook/data";
import { isUuid } from "@/lib/notebook/input";

const FOLDER_ACTIONS = { createFolder, createNote, saveFolder, deleteFolder, emptyTrash: emptyNoteTrash };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The Notebook's frame (4E-i): header with the account, view mode and Templates; the body streams in. */
export function NotebookShell({ pathname, children }: { pathname: string; children: ReactNode }) {
  return (
    <AppShell active="notebook" variant="app" headerAccount={<AccountControl pathname={pathname} />}>
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Notebook"
          icon={<NotebookPen />}
          soon
          dateRange=""
          account={null}
          viewMode={<UnitControl pathname={pathname} />}
        />
        <Suspense fallback={<NotebookSkeleton />}>{children}</Suspense>
      </div>
    </AppShell>
  );
}

function NotebookSkeleton() {
  return (
    // The S3B shape: the 312px Notes pane beside the document from 960px, the document alone below.
    <div aria-hidden className="grid grid-cols-1 items-start gap-4 min-[960px]:grid-cols-[312px_minmax(0,1fr)]">
      <PanelSkeleton className="h-[32rem] max-[959px]:hidden" />
      <PanelSkeleton className="h-[32rem]" />
    </div>
  );
}

const tradeFolder = (data: NotebookData) => data.folders.find((f) => f.kind === "trade")!;
const dayFolder = (data: NotebookData) => data.folders.find((f) => f.kind === "day")!;
// A day's summary uses Today's and Progress's accounts (active, not backtest; Q152), not the header's selection.
const tradesOfDay = (data: NotebookData, day: string) => data.dayTrades.filter((t) => t.closedAt && dayOf(t.closedAt, data.timeZone) === day);

/** One Notebook page: the frame with the open note (or none) for this view. */
export async function NotebookBody({ pathname, view }: { pathname: string; view: NotebookView }) {
  const [user, data] = await Promise.all([requireUser(pathname), loadNotebook(pathname)]);
  const NOTE_ACTIONS: NoteActions = { saveNote: saveNote.bind(null, user.id), setFavorite: setNoteFavorite, setTrashed: setNoteTrashed, deleteNote, findTradeNote };
  let pane: ReactNode;
  if (view.kind === "folder") {
    const known = view.key === "all" || view.key === "favorites" || view.key === "trash" || view.key === WEEKLY_FOLDER || data.folders.some((f) => f.id === view.key);
    if (!known) notFound();
    const name = view.key === "all" ? "All notes" : view.key === "favorites" ? "Favorites" : view.key === "trash" ? "Trash" : view.key === WEEKLY_FOLDER ? "Weekly reviews" : data.folders.find((f) => f.id === view.key)!.name;
    pane = <NoNoteOpen empty={false} folderName={name} />;
  } else if (view.kind === "note") {
    if (!isUuid(view.id)) notFound();
    const note = await loadNote(view.id);
    if (!note) notFound();
    if (note.tradeId) redirect(`/notebook/trade/${note.tradeId}` as Route);
    pane = <OwnNotePane key={note.id} note={note} folders={data.folders} templates={data.templates} actions={NOTE_ACTIONS} premium />;
  } else if (view.kind === "trade") {
    // A backtest trade's note opens here too, from All notes (V1.2 P0-1, decision 3).
    const trade = data.trades.find((t) => t.id === view.id) ?? data.noteTrades.find((t) => t.id === view.id);
    if (!trade) {
      pane = (
        <>
          <h2 id="note-title" className="sr-only">
            Trade note
          </h2>
          <EmptyState
            title="This trade isn't listed"
            description={`Trade Notes lists the trades in the accounts selected in the header${data.tradesCapped ? " (your newest 20,000)" : ""}, and every trade that has a note. Select its account in the header, or open a backtest trade from Backtesting.`}
          />
        </>
      );
    } else {
      const folder = tradeFolder(data);
      // The stored grade, as the trade page's Strategy tab draws it. A failed read says "Grade
      // unavailable" (never "not graded"), and the note still opens.
      const [live, note] = await Promise.all([
        loadLiveTrade(trade.id).catch((e: unknown) => {
          unstable_rethrow(e);
          return undefined;
        }),
        loadTradeNoteRow(trade.id),
      ]);
      const gradeState: TradeGradeState =
        trade.tradeType === "missed"
          ? { kind: "missed" }
          : !live
            ? { kind: "unavailable" }
            : { kind: "loaded", trade: live, gradeHref: live.backtestSessionId ? `/backtest/${live.backtestSessionId}/grade/${live.id}` : `/grade/${live.id}`, modelHref: live.modelSlug ? `/models/${live.modelSlug}` : null };
      pane = (
        <TradeNotePane
          key={trade.id}
          premium
          gradeState={gradeState}
          trade={trade}
          currency={data.currencies[trade.accountId] ?? "USD"}
          timeZone={data.timeZone}
          note={note}
          folderId={folder.id}
          templates={data.templates}
          defaultTemplateId={folder.defaultTemplateId}
          actions={NOTE_ACTIONS}
        />
      );
    }
  } else {
    // A real calendar date (2026-02-31 isn't), not in the future.
    const real = DAY.test(view.day) && new Date(`${view.day}T00:00:00Z`).toISOString().slice(0, 10) === view.day;
    if (!real || (data.today && view.day > data.today)) notFound();
    const entry = await loadJournalDay(view.day);
    if (view.kind === "recap") {
      if (!entry.closedAt) redirect(`/notebook/day/${view.day}` as Route);
      pane = <RecapPane entry={entry} today={data.today} trades={tradesOfDay(data, view.day)} breakevenR={data.dayBreakevenR} premium />;
    } else {
      pane = (
        <DayPane
          key={view.day}
          entry={entry}
          today={data.today}
          trades={tradesOfDay(data, view.day)}
          templates={data.templates}
          defaultTemplateId={dayFolder(data).defaultTemplateId}
          saveDay={saveNotebookDay.bind(null, user.id)}
          noSettings={!data.timeZone}
          breakevenR={data.dayBreakevenR}
          timeZone={data.timeZone}
          premium
        />
      );
    }
  }
  return (
    // S3 Live: the approved S3A document and S3B navigation (Ikram, 21 Dec 2026), on your own data.
    <NotebookFrame data={data} view={view} actions={FOLDER_ACTIONS} premiumDocument unifiedNavigation>
      <SaveIdentity userId={user.id}>{pane}</SaveIdentity>
    </NotebookFrame>
  );
}
