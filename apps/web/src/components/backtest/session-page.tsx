import type { Route } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { SessionResult } from "@/lib/backtest/actions";
import type { SessionPageView } from "@/lib/backtest/view";
import type { CreatedResult } from "@/lib/notebook/actions";
import { ArchiveSession } from "./archive-session";
import { RunningStrip, SessionTrades } from "./backtest-lab";
import { SessionNoteButton } from "./session-note-button";

/**
 * A session's page body (Phase 6B-i), shared by the app and its lab twin: the actions, the running
 * strip and the session's trades (each opens its trade page, where it is graded). Quick entry and
 * grading in one loop come in 6B-ii; the Stats tab in 6C.
 */
export function SessionPage({
  view,
  gradesRead,
  archive,
  openNote,
  links,
}: {
  view: SessionPageView;
  gradesRead: boolean;
  archive: (id: unknown, archived: unknown, rev: unknown) => Promise<SessionResult>;
  openNote: (sessionId: unknown) => Promise<CreatedResult>;
  links: { readonly addTrade: string; readonly importCsv: string; readonly edit: string; readonly tradeBase?: string; readonly notePath?: string };
}) {
  const { session } = view;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="type-section-title">
          {session.name}
          {session.archived ? <span className="type-label font-normal text-muted-foreground"> · archived</span> : null}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {session.archived ? null : (
            <>
              <Link href={links.addTrade as Route} className={buttonVariants({ size: "sm" })}>
                Add trade
              </Link>
              <Link href={links.importCsv as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
                Import CSV
              </Link>
              <Link href={links.edit as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
                Edit session
              </Link>
            </>
          )}
          <SessionNoteButton sessionId={session.id} open={openNote} notePath={links.notePath} />
          <ArchiveSession id={session.id} rev={session.rev} archived={session.archived} act={archive} />
        </div>
      </div>
      {session.archived ? <p className="type-label text-muted-foreground">Archived: no new trades or imports. Its trades can still be graded. Restore it to add more.</p> : null}
      {view.riskWarning ? <p className="type-label text-ochre">{view.riskWarning}</p> : null}
      {!gradesRead ? <p className="type-label text-ochre">Grades couldn&apos;t be read just now, so every trade shows as to grade. Reload to try again.</p> : null}
      <RunningStrip session={view.row} description={view.description} />
      {view.trades.length ? (
        <SessionTrades trades={view.trades} tradeBase={links.tradeBase} />
      ) : (
        <section className="card-surface flex flex-col items-start gap-3 p-5">
          <h2 className="type-card-title">No trades yet</h2>
          <p className="type-label text-muted-foreground">Add the trades you take as you replay, or import a cTrader file of them. Each one is sized and costed from this session.</p>
        </section>
      )}
    </div>
  );
}
