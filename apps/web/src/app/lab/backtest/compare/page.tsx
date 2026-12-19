import type { Metadata } from "next";
import { Suspense } from "react";
import { BacktestCompare, BacktestNav, SampleBadge } from "@/components/backtest/backtest-lab";
import { BacktestScopePill } from "@/components/backtest/backtest-scope-pill";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { BT_ACCOUNT, compareView } from "@/lab/backtest-data";

export const metadata: Metadata = { title: "Live vs Backtest · Lab" };

/** The sides and friction come from the URL, so the comparison streams in behind a placeholder. */
async function Compare({ params }: { params: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await params;
  const one = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : undefined);
  return <BacktestCompare view={compareView({ model: one("model"), cohort: one("cohort"), live: one("live"), friction: one("friction") })} />;
}

/** Live vs Backtest (Phase 6A lab): SLQ's current rule set against live trades on the same rules. */
export default function LabBacktestComparePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <AppShell active="backtest" now={LAB_NOW} headerScope={<BacktestScopePill label="Backtest · Compare" />}>
      <div className="flex flex-col gap-6">
        <PageHeader title="Live vs Backtest" soon period="In R" dateRange="" account={BT_ACCOUNT} viewMode={<SampleBadge />} actions={<BacktestNav active="compare" />} />
        <Suspense fallback={<div aria-busy className="card-surface h-[480px]" />}>
          <Compare params={searchParams} />
        </Suspense>
      </div>
    </AppShell>
  );
}
