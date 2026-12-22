import { PanelSkeleton } from "@/components/states";
import { BacktestFrame } from "@/components/backtest/backtest-frame";

/** The session's frame while it loads (its name arrives with the data). */
export default function SessionLoading() {
  return (
    <BacktestFrame title="Session" active="session" collapsed>
      <PanelSkeleton label="Loading the session" className="h-[520px]" />
    </BacktestFrame>
  );
}
