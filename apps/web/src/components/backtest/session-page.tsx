import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { SessionResult } from "@/lib/backtest/actions";
import type { SessionPageView } from "@/lib/backtest/view";
import type { CreatedResult } from "@/lib/notebook/actions";
import { ArchiveSession } from "./archive-session";
import { RunningStrip, SessionTrades } from "./backtest-lab";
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
  tab = "trades",
}: {
  view: SessionPageView;
  /** On the Stats tab, the workbench actions (Add trade, Import CSV) stay on Trades. */
  tab?: "trades" | "stats";
  archive: (id: unknown, archived: unknown, rev: unknown) => Promise<SessionResult>;
  openNote: (sessionId: unknown) => Promise<CreatedResult>;
  links: SessionLinks;
}) {
  const { session } = view;
  return (
    <>
      {session.archived ? null : (
        <>
          {/* The workbench's Save is this page's one primary action; the full form is secondary. */}
          {tab === "trades" ? (
            <>
              <Link href={links.addTrade as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
                Add trade
              </Link>
              <Link href={links.importCsv as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
                Import CSV
              </Link>
            </>
          ) : null}
          <Link href={links.edit as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
            Edit session
          </Link>
        </>
      )}
      <SessionNoteButton sessionId={session.id} open={openNote} notePath={links.notePath} />
      <ArchiveSession id={session.id} rev={session.rev} archived={session.archived} act={archive} />
    </>
  );
}

/** The frame's title for a session: its name (archived ones say so). */
export const sessionTitle = (view: SessionPageView) => (view.session.archived ? `${view.session.name} · archived` : view.session.name);

/** A session's page body: notes, the running strip and its trades (each opens its trade page). */
export function SessionPage({ view, gradesRead, links, workbench, timeZone, tabs }: { view: SessionPageView; gradesRead: boolean; links: SessionLinks; workbench?: ReactNode; timeZone: string; tabs?: ReactNode }) {
  const { session } = view;
  return (
    <div className="flex flex-col gap-6">
      {tabs}
      {session.archived ? <p className="type-label text-muted-foreground">Archived: no new trades or imports. Its trades can still be graded. Restore it to add more.</p> : null}
      {view.riskWarning ? <p className="type-label text-ochre">{view.riskWarning}</p> : null}
      {!gradesRead ? <p className="type-label text-ochre">Grades couldn&apos;t be read just now, so every trade shows as to grade. Reload to try again.</p> : null}
      <RunningStrip session={view.row} description={view.description} />
      {session.archived ? null : workbench}
      {view.trades.length ? (
        <SessionTrades trades={view.trades} tradeBase={links.tradeBase} timeZone={timeZone} />
      ) : (
        <section className="card-surface flex flex-col items-start gap-3 p-5">
          <h2 className="type-card-title">No trades yet</h2>
          <p className="type-label text-muted-foreground">Type each trade into the row above as you replay, or import a cTrader file of them. Each one is sized and costed from this session.</p>
        </section>
      )}
    </div>
  );
}
