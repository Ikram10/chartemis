import type { Metadata } from "next";
import { Suspense } from "react";
import { BacktestFrame, BacktestStart } from "@/components/backtest/backtest-frame";
import { BacktestHome } from "@/components/backtest/backtest-lab";
import { loadBacktest } from "@/lib/backtest/data";
import { homeView } from "@/lib/backtest/view";

export const metadata: Metadata = { title: "Backtesting" };

/** Backtesting (Phase 6B): your sessions, their figures in R, discretionary and no-session trades apart. */
export default function BacktestRoute() {
  return (
    <BacktestFrame title="Backtesting" active="sessions">
      <Suspense fallback={<div aria-busy className="card-surface h-[420px]"><span className="sr-only">Loading your backtest sessions</span></div>}>
        <Home />
      </Suspense>
    </BacktestFrame>
  );
}

async function Home() {
  const data = await loadBacktest("/backtest");
  // Rule sets show now; their Stats links join once the live Stats pages land (6C-i, after Checkpoint A).
  const { hasAccount, ...view } = homeView(data, "/backtest", null, false);
  if (!hasAccount) return <BacktestStart kind="account" />;
  if (!view.sessions.length && !view.noSession?.trades) return <BacktestStart kind="session" newHref={view.newSessionHref} />;
  return (
    <>
      {data.capped ? <p className="type-label text-ochre">Your newest 5,000 backtest trades are read; older ones aren&apos;t in these figures.</p> : null}
      <BacktestHome {...view} />
    </>
  );
}
