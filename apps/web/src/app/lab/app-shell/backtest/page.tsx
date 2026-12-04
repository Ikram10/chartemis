import { Suspense } from "react";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { BacktestHome } from "@/components/backtest/backtest-lab";
import { homeView } from "@/lib/backtest/view";
import { LAB_BACKTEST, LAB_BACKTEST_EDITED, LAB_BT_BASE } from "@/lab/app-shell-backtest";

type Search = Promise<Record<string, string | string[] | undefined>>;

/** `?rules=edited` (Q193): SLQ changed after its last grade, so nothing is graded on its present rules yet. */
async function Home({ searchParams }: { searchParams: Search }) {
  const edited = (await searchParams).rules === "edited";
  const view = homeView(edited ? LAB_BACKTEST_EDITED : LAB_BACKTEST, LAB_BT_BASE, `${LAB_BT_BASE}/compare`);
  return <BacktestHome {...view} />;
}

/** The live Backtesting home (6B-i, 6C-ii) on the lab's two sample sessions: the hero is SLQ's present rules (Q193). */
export default function LabAppShellBacktest({ searchParams }: { searchParams: Search }) {
  return (
    <BacktestFrame title="Backtesting" active="sessions" base={LAB_BT_BASE}>
      <Suspense fallback={<div aria-busy className="card-surface h-[420px]"><span className="sr-only">Loading your backtest sessions</span></div>}>
        <Home searchParams={searchParams} />
      </Suspense>
    </BacktestFrame>
  );
}
