import { History } from "lucide-react";
import type { Metadata } from "next";
import { BacktestHome, BacktestNav, SampleBadge } from "@/components/backtest/backtest-lab";
import { BacktestScopePill } from "@/components/backtest/backtest-scope-pill";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { BT_ACCOUNT, BT_COHORT_CARDS, BT_DISCRETIONARY, BT_NOT_GRADED, BT_SESSIONS } from "@/lab/backtest-data";

export const metadata: Metadata = { title: "Backtesting · Lab" };

const CURRENT = BT_COHORT_CARDS.find((c) => c.current)!;

/** Backtesting (Phase 6A lab): sessions, SLQ by rule set, discretionary trades apart (Q186). */
export default function LabBacktestPage() {
  return (
    <AppShell active="backtest" now={LAB_NOW} headerScope={<BacktestScopePill />}>
      <div className="flex flex-col gap-6">
        <PageHeader title="Backtesting" icon={<History />} context="In R · a backtest balance is notional" soon period="In R · a backtest balance is notional" dateRange="" account={BT_ACCOUNT} viewMode={<SampleBadge />} actions={<BacktestNav active="sessions" />} />
        <BacktestHome
          sessions={BT_SESSIONS}
          hero={{
            title: `SLQ · current rules (since ${CURRENT.since})`,
            figures: CURRENT.figures,
            note: "Net R after costs, backtest only. Discretionary trades are counted apart.",
            compareHref: "/lab/backtest/compare",
          }}
          earlier={BT_COHORT_CARDS.filter((c) => !c.current)}
          discretionary={BT_DISCRETIONARY}
          notGraded={BT_NOT_GRADED}
          notGradedHref="/lab/backtest/session"
          newSessionHref={null}
        />
      </div>
    </AppShell>
  );
}
