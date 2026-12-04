import type { Metadata } from "next";
import { Suspense } from "react";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { BacktestCompare } from "@/components/backtest/backtest-lab";
import { LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { compareView } from "@/lab/backtest-data";

export const metadata: Metadata = { title: "Live vs Backtest · Backtesting · Lab" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** The model, sides and friction come from the URL, so the comparison streams in behind a placeholder. */
async function Body({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  return <BacktestCompare view={compareView({ model: one("model"), cohort: one("cohort"), live: one("live"), friction: one("friction") })} />;
}

/** Live vs Backtest (6C-ii, for Checkpoint A) on the lab's sample sessions and live trades, through the shared builder. */
export default function LabAppShellCompare({ searchParams }: { searchParams: Search }) {
  return (
    <BacktestFrame title="Live vs Backtest" active="session" base={LAB_BT_BASE}>
      <Suspense fallback={<div aria-busy className="card-surface h-[480px]"><span className="sr-only">Loading the comparison</span></div>}>
        <Body searchParams={searchParams} />
      </Suspense>
    </BacktestFrame>
  );
}
