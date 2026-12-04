import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BacktestStats } from "@/components/backtest/backtest-stats";
import { loadDataset } from "@/lib/analytics/dataset";
import { loadBacktest } from "@/lib/backtest/data";
import { isUuid } from "@/lib/backtest/input";
import { statsInputOf } from "@/lib/backtest/live-stats";
import { backtestStats } from "@/lib/backtest/stats";
import { sessionView } from "@/lib/backtest/view";
import { loadLibrary } from "@/lib/models/data";

export async function generateMetadata({ params }: PageProps<"/backtest/[session]/stats">): Promise<Metadata> {
  const { session: id } = await params;
  const view = isUuid(id) ? sessionView(await loadBacktest(`/backtest/${id}`), id) : null;
  return { title: view ? `${view.session.name} · Stats · Backtesting` : "Stats · Backtesting" };
}

/**
 * A session's Stats tab (Phase 6C-i): its trades from the backtest dataset (one session, never mixed
 * with live trades), in R only. A session that isn't a UUID, or isn't yours, is not-found before the
 * dataset is read.
 */
export default async function SessionStatsRoute({ params }: PageProps<"/backtest/[session]/stats">) {
  const { session: id } = await params;
  if (!isUuid(id)) notFound();
  const path = `/backtest/${id}`;
  const data = await loadBacktest(path);
  const view = sessionView(data, id);
  if (!view) notFound();
  const sid = view.session.id;
  const [dataset, library] = await Promise.all([loadDataset(`${path}/stats`, { kind: "backtest", session: sid }), loadLibrary(path)]);
  const firstToGrade = view.trades.find((t) => !t.snapshot);
  return (
    <>
      {dataset.capped ? <p className="type-label text-ochre">This session has more than 20,000 trades; the oldest aren&apos;t in these figures.</p> : null}
      {data.capped ? <p className="type-label text-ochre">Only your newest 5,000 backtest trades are checked for their rule set, so older ones aren&apos;t counted in &ldquo;graded on N rule sets&rdquo;.</p> : null}
      <BacktestStats view={backtestStats(statsInputOf(dataset, library, data.trades))} notGradedHref={firstToGrade ? `/backtest/${sid}/grade/${firstToGrade.id}` : null} />
    </>
  );
}
