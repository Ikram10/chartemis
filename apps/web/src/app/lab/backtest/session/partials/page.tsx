import type { Metadata } from "next";
import { BacktestNav, SampleBadge } from "@/components/backtest/backtest-lab";
import { BacktestScopePill } from "@/components/backtest/backtest-scope-pill";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { BT_ACCOUNT, WORKBENCH_SESSION } from "@/lab/backtest-data";
import { SampleRow } from "../sample-row";

export const metadata: Metadata = { title: "Partial exits · SLQ London · Mar 2026 · Backtesting · Lab" };

/** The quick-entry row with a partial exit and the exit at target (V1.2 P1): nothing is saved. */
export default function LabBacktestPartialsPage() {
  const s = WORKBENCH_SESSION;
  return (
    <AppShell active="backtest" now={LAB_NOW} collapsed headerScope={<BacktestScopePill label={`Backtest · ${s.name}`} />}>
      <div className="flex max-w-[1600px] flex-col gap-6">
        <PageHeader title={s.name} soon period="In R" dateRange="" account={BT_ACCOUNT} viewMode={<SampleBadge />} actions={<BacktestNav active="session" />} />
        <SampleRow rangeLabel={s.range} partials />
      </div>
    </AppShell>
  );
}
