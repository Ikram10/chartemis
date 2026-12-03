import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { LabSession } from "./lab-session";

/** A live session's page (6B-i) on the lab's March session; nothing is saved. */
export default function LabAppShellSession() {
  return (
    <BacktestFrame title="Session" active="session" base={LAB_BT_BASE} collapsed>
      <LabSession />
    </BacktestFrame>
  );
}
