import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { newFormValues } from "@/lib/backtest/view";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { LabSessionForm } from "./lab-session-form";

/** New session (6B-i) on the lab's data: prefilled from the last session; nothing is saved. */
export default function LabAppShellNewSession() {
  return (
    <BacktestFrame title="New session" active="session" unit={false} base={LAB_BT_BASE}>
      <LabSessionForm initial={newFormValues(LAB_BACKTEST, "2026-12-02")} accounts={LAB_BACKTEST.accounts} models={LAB_BACKTEST.models} yourRiskPct={LAB_BACKTEST.yourRiskPct} instruments={LAB_BACKTEST.instruments} />
    </BacktestFrame>
  );
}
