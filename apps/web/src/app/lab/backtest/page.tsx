import type { Metadata } from "next";
import { BacktestHome, BacktestNav, SampleBadge } from "@/components/backtest/backtest-lab";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { BT_ACCOUNT, BT_COHORT_CARDS, BT_DISCRETIONARY, BT_NOT_GRADED, BT_SESSIONS } from "@/lab/backtest-data";

export const metadata: Metadata = { title: "Backtesting · Lab" };

/** Backtesting (Phase 6A lab): sessions, SLQ by rule set, discretionary trades apart (Q186). */
export default function LabBacktestPage() {
  return (
    <AppShell active="backtest" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <PageHeader title="Backtesting" soon period="In R · a backtest balance is notional" dateRange="" account={BT_ACCOUNT} viewMode={<SampleBadge />} actions={<BacktestNav active="sessions" />} />
        <BacktestHome sessions={BT_SESSIONS} cohorts={BT_COHORT_CARDS} discretionary={BT_DISCRETIONARY} notGraded={BT_NOT_GRADED} />
      </div>
    </AppShell>
  );
}
