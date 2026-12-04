import { BacktestFrame } from "@/components/backtest/backtest-frame";

/** The session's frame while it loads (its name arrives with the data). */
export default function SessionLoading() {
  return (
    <BacktestFrame title="Session" active="session" collapsed>
      <div aria-busy className="card-surface h-[520px]">
        <span className="sr-only">Loading the session</span>
      </div>
    </BacktestFrame>
  );
}
