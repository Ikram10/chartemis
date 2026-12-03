import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArchiveSession } from "@/components/backtest/archive-session";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { RunningStrip, SessionTrades } from "@/components/backtest/backtest-lab";
import { SessionNoteButton } from "@/components/backtest/session-note-button";
import { buttonVariants } from "@/components/ui/button";
import { setSessionArchived } from "@/lib/backtest/actions";
import { loadBacktest } from "@/lib/backtest/data";
import { isUuid } from "@/lib/backtest/input";
import { openSessionNote } from "@/lib/notebook/actions";
import { sessionView } from "@/lib/backtest/view";

export const metadata: Metadata = { title: "Session · Backtesting" };

/**
 * A session (Phase 6B-i): the running strip, its trades (each opens its trade page, where it is
 * graded) and its settings. Quick entry and grading in one loop come in 6B-ii; the Stats tab in 6C.
 */
export default function SessionRoute({ params }: PageProps<"/backtest/[session]">) {
  return (
    <BacktestFrame title="Session" active="session" collapsed>
      <Suspense fallback={<div aria-busy className="card-surface h-[520px]"><span className="sr-only">Loading the session</span></div>}>
        <Session params={params} />
      </Suspense>
    </BacktestFrame>
  );
}

async function Session({ params }: { params: PageProps<"/backtest/[session]">["params"] }) {
  const { session: id } = await params;
  if (!isUuid(id)) notFound();
  const data = await loadBacktest(`/backtest/${id}`);
  const view = sessionView(data, id);
  if (!view) notFound();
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
              <Link href={`/add-trade?session=${session.id}` as Route} className={buttonVariants({ size: "sm" })}>
                Add trade
              </Link>
              <Link href={`/import?session=${session.id}` as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
                Import CSV
              </Link>
              <Link href={`/backtest/${session.id}/edit` as Route} className={buttonVariants({ size: "sm", variant: "outline" })}>
                Edit session
              </Link>
            </>
          )}
          <SessionNoteButton sessionId={session.id} open={openSessionNote} />
          <ArchiveSession id={session.id} rev={session.rev} archived={session.archived} act={setSessionArchived} />
        </div>
      </div>
      {session.archived ? <p className="type-label text-muted-foreground">Archived: no new trades or imports. Its trades can still be graded. Restore it to add more.</p> : null}
      {view.riskWarning ? <p className="type-label text-ochre">{view.riskWarning}</p> : null}
      {!data.gradesRead ? <p className="type-label text-ochre">Grades couldn&apos;t be read just now, so every trade shows as to grade. Reload to try again.</p> : null}
      <RunningStrip session={view.row} description={view.description} />
      {view.trades.length ? (
        <SessionTrades trades={view.trades} tradeBase="/trades" />
      ) : (
        <section className="card-surface flex flex-col items-start gap-3 p-5">
          <h2 className="type-card-title">No trades yet</h2>
          <p className="type-label text-muted-foreground">Add the trades you take as you replay, or import a cTrader file of them. Each one is sized and costed from this session.</p>
        </section>
      )}
    </div>
  );
}
