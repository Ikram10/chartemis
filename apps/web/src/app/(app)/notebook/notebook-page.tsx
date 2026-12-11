import "server-only";
import type { Route } from "next";
import Link from "next/link";
import { notFound, redirect, unstable_rethrow } from "next/navigation";
import { LiveStrategyTab } from "@/components/trade/live-strategy";
import { loadLiveTrade } from "@/lib/trades/trade-page";
import { Suspense, type ReactNode } from "react";
import { FileText } from "lucide-react";
import { AccountControl, UnitControl } from "@/components/accounts/header-controls";
import { dayOf, NotebookFrame, WEEKLY_FOLDER, type NotebookView } from "@/components/notebook/live-notebook";
import { DayPane, NoNoteOpen, OwnNotePane, RecapPane, TradeNotePane, type NoteActions } from "@/components/notebook/note-panes";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { saveDailyEntry } from "@/lib/journal/actions";
import { createFolder, createNote, deleteFolder, deleteNote, emptyNoteTrash, saveFolder, saveNote, setNoteFavorite, setNoteTrashed } from "@/lib/notebook/actions";
import { loadJournalDay, loadNote, loadNotebook, loadTradeNoteRow, type NotebookData } from "@/lib/notebook/data";
import { isUuid } from "@/lib/notebook/input";

const FOLDER_ACTIONS = { createFolder, createNote, saveFolder, deleteFolder, emptyTrash: emptyNoteTrash };
const NOTE_ACTIONS: NoteActions = { saveNote, setFavorite: setNoteFavorite, setTrashed: setNoteTrashed, deleteNote };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The Notebook's frame (4E-i): header with the account, view mode and Templates; the body streams in. */
export function NotebookShell({ pathname, children }: { pathname: string; children: ReactNode }) {
  return (
    <AppShell active="notebook" variant="app">
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Notebook"
          soon
          dateRange=""
          account={<AccountControl pathname={pathname} />}
          viewMode={<UnitControl pathname={pathname} />}
          actions={
            <div className="flex justify-end">
              <Link href={"/notebook/templates" as Route} className={buttonVariants({ variant: "secondary" })}>
                <FileText aria-hidden strokeWidth={1.5} /> Templates
              </Link>
            </div>
          }
        />
        <Suspense fallback={<NotebookSkeleton />}>{children}</Suspense>
      </div>
    </AppShell>
  );
}

function NotebookSkeleton() {
  return (
    <div aria-hidden className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[230px_300px_minmax(0,1fr)]">
      <div className="card-surface h-80 lg:max-xl:hidden" />
      <div className="card-surface h-96" />
      <div className="card-surface h-[32rem]" />
    </div>
  );
}

const tradeFolder = (data: NotebookData) => data.folders.find((f) => f.kind === "trade")!;
const dayFolder = (data: NotebookData) => data.folders.find((f) => f.kind === "day")!;
// A day's summary uses Today's and Progress's accounts (active, not backtest; Q152), not the header's selection.
const tradesOfDay = (data: NotebookData, day: string) => data.dayTrades.filter((t) => t.closedAt && dayOf(t.closedAt, data.timeZone) === day);

/** One Notebook page: the frame with the open note (or none) for this view. */
export async function NotebookBody({ pathname, view }: { pathname: string; view: NotebookView }) {
  const data = await loadNotebook(pathname);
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
    pane = <OwnNotePane note={note} folders={data.folders} templates={data.templates} actions={NOTE_ACTIONS} />;
  } else if (view.kind === "trade") {
    // A backtest trade's note opens here too, from All notes (V1.2 P0-1, decision 3).
    const trade = data.trades.find((t) => t.id === view.id) ?? data.noteTrades.find((t) => t.id === view.id);
    if (!trade) {
      pane = (
        <>
          <h2 id="note-title" className="sr-only">
            Trade note
          </h2>
          <EmptyState title="This trade isn't listed" description="It may be in an account you haven't selected, or older than your newest 500 trades. Open it from its account's trades, or from Backtesting for a backtest trade." />
        </>
      );
    } else {
      const folder = tradeFolder(data);
      // The stored grade, as the trade page's Strategy tab draws it; the note still opens without it.
      const [live, note] = await Promise.all([
        loadLiveTrade(trade.id).catch((e: unknown) => {
          unstable_rethrow(e);
          return null;
        }),
        loadTradeNoteRow(trade.id),
      ]);
      pane = (
        <TradeNotePane
          key={trade.id}
          grade={live && live.tradeType !== "missed" ? <LiveStrategyTab trade={live} gradeHref={live.backtestSessionId ? `/backtest/${live.backtestSessionId}/grade/${live.id}` : `/grade/${live.id}`} modelHref={live.modelSlug ? `/models/${live.modelSlug}` : null} /> : undefined}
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
      pane = <RecapPane entry={entry} today={data.today} trades={tradesOfDay(data, view.day)} breakevenR={data.dayBreakevenR} />;
    } else {
      pane = (
        <DayPane
          key={view.day}
          entry={entry}
          today={data.today}
          trades={tradesOfDay(data, view.day)}
          templates={data.templates}
          defaultTemplateId={dayFolder(data).defaultTemplateId}
          saveDay={saveDailyEntry}
          noSettings={!data.timeZone}
          breakevenR={data.dayBreakevenR}
        />
      );
    }
  }
  return (
    <NotebookFrame data={data} view={view} actions={FOLDER_ACTIONS}>
      {pane}
    </NotebookFrame>
  );
}
