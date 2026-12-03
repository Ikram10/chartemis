import type { Metadata } from "next";
import { Suspense } from "react";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { CohortStatsBody } from "@/components/backtest/backtest-stats";
import { backtestStats } from "@/lib/backtest/stats";
import { pickCohort } from "@/lib/backtest/view";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { labStatsInput } from "@/lab/backtest-stats";
import type { BtTrade } from "@/lab/backtest-data";

export const metadata: Metadata = { title: "Rule set stats · Backtesting · Lab" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** The URL picks the rule set, so it streams in behind a placeholder. */
async function Body({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const pick = pickCohort(LAB_BACKTEST.trades, LAB_BACKTEST.models, LAB_BACKTEST.timeZone, { model: one(sp.model), cohort: one(sp.cohort) }, LAB_BT_BASE);
  return <CohortStatsBody pick={pick} view={pick.cohort ? backtestStats(labStatsInput(pick.cohort.trades as readonly BtTrade[])) : null} />;
}

/** A model's rule set (cohort) Stats (6C, for Checkpoint A) on the lab's sample backtest; `?model=&cohort=` picks an earlier set. */
export default function LabAppShellCohortStats({ searchParams }: { searchParams: Search }) {
  return (
    <BacktestFrame title="Rule set stats" active="session" base={LAB_BT_BASE} backLabel="Backtesting">
      <Suspense fallback={<div aria-busy className="card-surface h-[480px]"><span className="sr-only">Loading the rule set</span></div>}>
        <Body searchParams={searchParams} />
      </Suspense>
    </BacktestFrame>
  );
}
