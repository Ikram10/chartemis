import type { Metadata } from "next";
import { BacktestNav, EntryRow, RunningStrip, SampleBadge, SessionTrades } from "@/components/backtest/backtest-lab";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { BT_ACCOUNT, WORKBENCH_BALANCE, WORKBENCH_INSTRUMENT, WORKBENCH_ROW, WORKBENCH_SESSION, WORKBENCH_SESSION_SIZING, WORKBENCH_SETTINGS, WORKBENCH_TRADES } from "@/lab/backtest-data";

export const metadata: Metadata = { title: "SLQ London · Mar 2026 · Backtesting · Lab" };

/** The workbench (Phase 6A lab): quick entry with its live preview, the running strip and the session's trades. */
export default function LabBacktestSessionPage() {
  const s = WORKBENCH_SESSION;
  return (
    <AppShell active="backtest" now={LAB_NOW} collapsed>
      <div className="flex max-w-[1600px] flex-col gap-6">
        <PageHeader
          title={s.name}
          soon
          period="In R"
          dateRange=""
          account={BT_ACCOUNT}
          viewMode={<SampleBadge />}
          actions={<BacktestNav active="session" />}
        />
        <RunningStrip session={s} description={`SLQ · ${s.range} · ${WORKBENCH_SESSION_SIZING.riskPct}% risk on $${WORKBENCH_BALANCE.toLocaleString("en-GB")} · $${WORKBENCH_SESSION_SIZING.commissionPerLot} per lot.`} />
        <EntryRow start={WORKBENCH_ROW} session={WORKBENCH_SESSION_SIZING} balance={WORKBENCH_BALANCE} riskCapPct={1} instrument={WORKBENCH_INSTRUMENT} settings={WORKBENCH_SETTINGS} sessionRange={{ from: "2026-03-02", to: "2026-03-20", label: s.range }} />
        <SessionTrades trades={WORKBENCH_TRADES} />
      </div>
    </AppShell>
  );
}
