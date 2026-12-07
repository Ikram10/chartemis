import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { SessionResult } from "@/lib/backtest/actions";
import type { SessionPageView } from "@/lib/backtest/view";
import type { CreatedResult } from "@/lib/notebook/actions";
import { ArchiveSession } from "./archive-session";
import { RunningStrip, SessionTrades, type SessionTradeRemoval } from "./backtest-lab";
import { SessionMoreMenu } from "./session-more-menu";
import { SessionNoteButton } from "./session-note-button";

/**
 * A session's page body (Phase 6B), shared by the app and its lab twin: the actions, the running
 * strip, the workbench (quick entry and grading in one loop, 6B-ii) and the session's trades, under
 * the Trades · Stats tabs (6C).
 */
type SessionLinks = { readonly addTrade: string; readonly importCsv: string; readonly edit: string; readonly tradeBase?: string; readonly notePath?: string };

/** The session's actions, in the frame's header beside its name. */
export function SessionActions({
  view,
  archive,
  openNote,
  links,
}: {
  view: SessionPageView;
  archive: (id: unknown, archived: unknown, rev: unknown) => Promise<SessionResult>;
  openNote: (sessionId: unknown) => Promise<CreatedResult>;
  links: SessionLinks;
}) {
  const { session } = view;
  return (
    <>
      {session.archived ? null : (
        <>
          {/* The workbench's Save is this page's one primary action (V1.1 P1-9): Import CSV and the note
              stay in view; the full Add trade form and Edit session sit behind ⋯. */}
          <Link href={links.importCsv as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
            Import CSV
          </Link>
        </>
      )}
      <SessionNoteButton sessionId={session.id} open={openNote} notePath={links.notePath} />
      <ArchiveSession id={session.id} rev={session.rev} archived={session.archived} act={archive} />
      {session.archived ? null : <SessionMoreMenu addTrade={links.addTrade} edit={links.edit} />}
    </>
  );
}

/** The frame's title for a session: its name (archived ones say so). */
export const sessionTitle = (view: SessionPageView) => (view.session.archived ? `${view.session.name} · archived` : view.session.name);

/** A session's page body: notes, the running strip and its trades (each opens its trade page). */
/** `removal`: Remove and Undo on each trade (Q192); left out, the lab's pretend ones. None on an archived session. */
export function SessionPage({ view, gradesRead, links, workbench, timeZone, tabs, removal }: { view: SessionPageView; gradesRead: boolean; links: SessionLinks; workbench?: ReactNode; timeZone: string; tabs?: ReactNode; removal?: SessionTradeRemoval }) {
  const { session } = view;
  return (
    <div className="flex flex-col gap-6">
      {tabs}
      {session.archived ? <p className="type-label text-muted-foreground">Archived: no new trades or imports. Its trades can still be graded. Restore it to add more.</p> : null}
      {view.riskWarning ? <p className="type-label text-ochre">{view.riskWarning}</p> : null}
      {!gradesRead ? <p className="type-label text-ochre">Grades couldn&apos;t be read just now, so every trade shows as to grade. Reload to try again.</p> : null}
      <RunningStrip session={view.row} description={view.description} privateDescription={view.privateDescription} gradesRead={gradesRead} />
      {session.archived ? null : workbench}
      {view.trades.length ? (
        <SessionTrades trades={view.trades} tradeBase={links.tradeBase} timeZone={timeZone} removal={session.archived ? null : removal} />
      ) : (
        <section className="card-surface flex flex-col items-start gap-3 p-5">
          <h2 className="type-card-title">No trades yet</h2>
          <p className="type-label text-muted-foreground">Type each trade into the row above as you replay, or import a cTrader file of them. Each one is sized and costed from this session.</p>
        </section>
      )}
    </div>
  );
}
