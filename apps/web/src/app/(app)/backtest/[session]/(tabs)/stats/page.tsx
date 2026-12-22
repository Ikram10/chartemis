import { Unread } from "@/components/unread";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BacktestStats, SessionRuleSets } from "@/components/backtest/backtest-stats";
import { loadDataset } from "@/lib/analytics/dataset";
import { loadBacktest } from "@/lib/backtest/data";
import { isUuid } from "@/lib/backtest/input";
import { statsInputOf } from "@/lib/backtest/live-stats";
import { backtestStats } from "@/lib/backtest/stats";
import { pickCohort, sessionView } from "@/lib/backtest/view";
import { loadLibrary } from "@/lib/models/data";

export async function generateMetadata({ params }: PageProps<"/backtest/[session]/stats">): Promise<Metadata> {
  const { session: id } = await params;
  const view = isUuid(id) ? sessionView(await loadBacktest(`/backtest/${id}`), id) : null;
  return { title: view ? `${view.session.name} · Stats · Backtesting` : "Stats · Backtesting" };
}

/**
 * A session's Stats tab (Phase 6C-i): its trades from the backtest dataset (one session, never mixed
 * with live trades), in R only. A session that isn't a UUID, or isn't yours, is not-found before the
 * dataset is read. Pooled by default; a session graded on more than one rule set offers each one
 * (`?model=&cohort=`, Q194), keeping its discretionary and ungraded trades counted apart.
 */
export default async function SessionStatsRoute({ params, searchParams }: PageProps<"/backtest/[session]/stats">) {
  const [{ session: id }, sp] = await Promise.all([params, searchParams]);
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  if (!isUuid(id)) notFound();
  const path = `/backtest/${id}`;
  const data = await loadBacktest(path);
  const view = sessionView(data, id);
  if (!view) notFound();
  if (!data.gradesRead) return <Unread card what="This session's grades" />;
  const sid = view.session.id;
  const [dataset, library] = await Promise.all([loadDataset(`${path}/stats`, { kind: "backtest", session: sid }), loadLibrary(path)]);
  const firstToGrade = view.trades.find((t) => !t.snapshot);
  const stats = `/backtest/${sid}/stats`;
  const pick = pickCohort(view.trades, data, { model: one(sp.model), cohort: one(sp.cohort) }, (m, h) => `${stats}?model=${encodeURIComponent(m)}&cohort=${h}`, stats, data.trades);
  // One rule set keeps the session's discretionary and ungraded trades, so they're still counted apart (Q186).
  const ids = pick.cohort ? new Set([...pick.cohort.trades, ...view.trades.filter((t) => !t.snapshot || t.snapshot.discretionary)].map((t) => t.id)) : undefined;
  return (
    <div className="flex flex-col gap-6">
      {dataset.capped ? <p className="type-label text-warn">This session has more than 20,000 trades; the oldest aren&apos;t in these figures.</p> : null}
      {data.capped ? <p className="type-label text-warn">Only your newest 5,000 backtest trades are checked for their rule set, so older ones aren&apos;t counted in &ldquo;graded on N rule sets&rdquo;.</p> : null}
      <SessionRuleSets pick={pick} />
      <BacktestStats view={backtestStats(statsInputOf(dataset, library, data.trades, ids, true))} notGradedHref={firstToGrade ? `/backtest/${sid}/grade/${firstToGrade.id}` : null} />
    </div>
  );
}
