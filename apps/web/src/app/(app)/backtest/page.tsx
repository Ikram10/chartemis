import { Unread } from "@/components/unread";
import Link from "@/components/ui/link";
import type { Route } from "next";
import { PanelSkeleton } from "@/components/states";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BacktestFrame, BacktestStart } from "@/components/backtest/backtest-frame";
import { BacktestHome } from "@/components/backtest/backtest-lab";
import { loadBacktest } from "@/lib/backtest/data";
import { buttonVariants } from "@/components/ui/button";
import { homeView } from "@/lib/backtest/view";

export const metadata: Metadata = { title: "Backtesting" };

/** Backtesting (Phase 6B): your sessions, their figures in R, discretionary and no-session trades apart. */
export default function BacktestRoute() {
  return (
    <BacktestFrame title="Backtesting" active="sessions">
      <Suspense fallback={<PanelSkeleton label="Loading your backtest sessions" className="h-[420px]" />}>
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
  // With no grades read, every trade would look ungraded and every figure empty: name the sessions only.
  if (!data.gradesRead) {
    return (
      <>
        <Unread card what="Your backtest grades" detail="Your sessions are below without their figures." />
        <ul aria-label="Your sessions" className="card-surface flex flex-col gap-3 p-5">
          {data.sessions.map((s) => (
            <li key={s.id}>
              <Link href={`/backtest/${s.id}` as Route} className="type-body rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {s.name}
              </Link>
            </li>
          ))}
        </ul>
        <Link href={view.newSessionHref as Route} className={buttonVariants({ variant: "secondary", className: "self-start" })}>
          New session
        </Link>
      </>
    );
  }
  return (
    <>
      {data.capped ? <p className="type-label text-warn">Your newest 5,000 backtest trades are read; older ones aren&apos;t in these figures.</p> : null}
      <BacktestHome {...view} />
    </>
  );
}
