import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { BacktestHome } from "@/components/backtest/backtest-lab";
import { homeView } from "@/lib/backtest/view";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";

/** The live Backtesting home (6B-i) on the lab's two sample sessions. */
export default function LabAppShellBacktest() {
  const view = homeView(LAB_BACKTEST, LAB_BT_BASE);
  return (
    <BacktestFrame title="Backtesting" active="sessions" base={LAB_BT_BASE}>
      <BacktestHome {...view} />
    </BacktestFrame>
  );
}
