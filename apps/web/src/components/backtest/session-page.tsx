import { Unread } from "@/components/unread";
import type { Route } from "next";
import Link from "@/components/ui/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { SessionResult } from "@/lib/backtest/actions";
import type { SessionPageView } from "@/lib/backtest/view";
import type { CreatedResult } from "@/lib/notebook/actions";
import { ArchiveSession } from "./archive-session";
import { RunningStrip, SessionPanes, SessionTrades, type RemoveSessionTrade } from "./backtest-lab";
import { SessionMoreMenu } from "./session-more-menu";
import { SessionNoteButton } from "./session-note-button";

/**
 * A session's page body (Phase 6B), shared by the app and its lab twin: the actions, the running
 * strip, the workbench (quick entry and grading in one loop, 6B-ii) and the session's trades, under
 * the Trades · Stats tabs (6C).
 */
type SessionLinks = { readonly addTrade: string; readonly importCsv: string; readonly edit: string; readonly tradeBase?: string; readonly notePath?: string; readonly compareBase?: string };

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
          {/* The workbench's Save is this page's one primary action (V1.1 P1-9): Import CSV, Edit
              session and the note stay in view; Archive and the full Add trade form sit behind ⋯ (P2-1). */}
          <Link href={links.importCsv as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
            Import CSV
          </Link>
          <Link href={links.edit as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
            Edit session
          </Link>
        </>
      )}
      <SessionNoteButton sessionId={session.id} open={openNote} notePath={links.notePath} />
      {session.archived ? (
        <ArchiveSession id={session.id} rev={session.rev} archived={session.archived} act={archive} />
      ) : (
        <SessionMoreMenu addTrade={links.addTrade} archive={{ id: session.id, rev: session.rev, act: archive }} />
      )}
    </>
  );
}

/** The frame's title for a session: its name (archived ones say so). */
export const sessionTitle = (view: SessionPageView) => (view.session.archived ? `${view.session.name} · archived` : view.session.name);

/** A session's page body: notes, the running strip and its trades (each opens its trade page). */
export function SessionPage({ view, gradesRead, links, workbench, timeZone, tabs, remove, milestoneTrades, bookmark }: { view: SessionPageView; gradesRead: boolean; links: SessionLinks; workbench?: ReactNode; /** The replay bookmark strip (N06), above the entry row; shown on an archived session too. */ bookmark?: ReactNode; timeZone: string; tabs?: ReactNode; remove?: RemoveSessionTrade; milestoneTrades?: number }) {
  const { session } = view;
  return (
    // A readable width on ultrawide screens (V1.2 P2-b): the row and its table never stretch past 100rem.
    <div className="flex w-full max-w-[100rem] flex-col gap-6">
      {tabs}
      {session.archived ? <p className="type-label text-muted-foreground">Archived: no new trades or imports. Its trades can still be graded. Restore it to add more.</p> : null}
      {view.riskWarning ? <p className="type-label text-warn">{view.riskWarning}</p> : null}
      {!gradesRead ? <Unread what="Grades" detail="Until they are, every trade shows as to grade." /> : null}
      <RunningStrip
        session={view.row}
        description={view.description}
        privateDescription={view.privateDescription}
        gradesRead={gradesRead}
        compareHref={links.compareBase ? `${links.compareBase}?model=${encodeURIComponent(session.modelId)}` : undefined}
        milestoneTrades={milestoneTrades}
      />
      {bookmark}
      <SessionPanes
        ticket={session.archived ? null : workbench}
        trades={
          view.trades.length ? (
            <SessionTrades trades={view.trades} tradeBase={links.tradeBase} timeZone={timeZone} remove={session.archived ? undefined : remove} />
          ) : (
            <section className="card-surface flex flex-col items-start gap-3 p-5">
              <h2 className="type-card-title">No trades yet</h2>
              <p className="type-label text-muted-foreground">Type each trade into the row as you replay, or import a cTrader file of them. Each one is sized and costed from this session.</p>
            </section>
          )
        }
      />
    </div>
  );
}
