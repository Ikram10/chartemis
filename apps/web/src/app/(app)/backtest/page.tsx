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
  // No backtest account yet is fine: New session makes one (Q195).
  const view = homeView(data, "/backtest", "/backtest/compare");
  if (!view.sessions.length && !view.noSession?.trades) return <BacktestStart kind="session" newHref={view.newSessionHref} />;
  return (
    <>
      {data.capped ? <p className="type-label text-ochre">Your newest 5,000 backtest trades are read; older ones aren&apos;t in these figures.</p> : null}
      <BacktestHome {...view} />
    </>
  );
}
