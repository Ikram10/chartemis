import { Unread } from "@/components/unread";
import { PanelSkeleton } from "@/components/states";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { CohortStatsBody } from "@/components/backtest/backtest-stats";
import { loadDataset } from "@/lib/analytics/dataset";
import { loadBacktest } from "@/lib/backtest/data";
import { statsInputOf } from "@/lib/backtest/live-stats";
import { backtestStats } from "@/lib/backtest/stats";
import { cohortStatsHref, pickCohort } from "@/lib/backtest/view";
import { loadLibrary } from "@/lib/models/data";

export const metadata: Metadata = { title: "Rule set stats · Backtesting" };

type Search = Promise<Record<string, string | string[] | undefined>>;
const PATH = "/backtest/stats";

/** The URL picks the rule set (`?model=&cohort=`), so the body streams in behind a placeholder. */
async function Body({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const data = await loadBacktest(PATH);
  if (!data.gradesRead) return <Unread card what="Your backtest grades" />;
  const pick = pickCohort(data.trades, data, { model: one(sp.model), cohort: one(sp.cohort) }, (m, h) => cohortStatsHref("/backtest", m, h));
  if (!pick.cohort) return <CohortStatsBody pick={pick} view={null} />;
  // Every backtest account, every session: a rule set spans sessions; live trades never join it.
  const [dataset, library] = await Promise.all([loadDataset(PATH, { kind: "backtest" }), loadLibrary(PATH)]);
  const ids = new Set(pick.cohort.trades.map((t) => t.id));
  return (
    <>
      {data.capped || dataset.capped ? <p className="type-label text-warn">{data.capped ? "Rule sets are found among your newest 5,000 backtest trades" : "Your newest 20,000 backtest trades are read"}; older ones aren&apos;t in these figures.</p> : null}
      <CohortStatsBody pick={pick} view={backtestStats(statsInputOf(dataset, library, data.trades, ids))} />
    </>
  );
}

/** A model's rule set (cohort) Stats (Phase 6C-i): the active set (present rules, Q193) by default, an earlier one by its link. */
export default function CohortStatsRoute({ searchParams }: { searchParams: Search }) {
  return (
    <BacktestFrame title="Rule set stats" active="session">
      <Suspense fallback={<PanelSkeleton shape="chart" label="Loading the rule set" className="h-[480px]" />}>
        <Body searchParams={searchParams} />
      </Suspense>
    </BacktestFrame>
  );
}
