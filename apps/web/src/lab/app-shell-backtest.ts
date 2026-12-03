import type { BacktestData, LiveSession } from "@/lib/backtest/data";
import { BACKTEST_TRADES, BT_ACCOUNT, WORKBENCH_SESSION_SIZING } from "./backtest-data";

/**
 * The live Backtesting pages on the lab's sample sessions (Phase 6B-i twins): the two 6A sessions as
 * session rows (0027's shape) and their trades, through the same views as the app. Nothing is saved.
 */
export const LAB_BT_BASE = "/lab/app-shell/backtest";
const ACCOUNT = "00000000-0000-4000-b000-000000000001";
const MODEL = "00000000-0000-4000-b000-000000000002";

const session = (s: Pick<LiveSession, "id" | "name" | "studiedOn" | "rangeFrom" | "rangeTo" | "targetTrades">): LiveSession => ({
  ...s,
  accountId: ACCOUNT,
  accountName: BT_ACCOUNT,
  moneySymbol: "$",
  modelId: MODEL,
  modelName: "SLQ",
  symbol: "EURUSD",
  riskPct: WORKBENCH_SESSION_SIZING.riskPct,
  commissionPerLot: WORKBENCH_SESSION_SIZING.commissionPerLot,
  archived: false,
  rev: 3,
  hasTrades: true,
});

export const LAB_BACKTEST: BacktestData = {
  accounts: [{ id: ACCOUNT, name: BT_ACCOUNT, active: true }],
  models: [{ id: MODEL, name: "SLQ", archived: false }],
  sessions: [
    session({ id: "mar", name: "SLQ London · Mar 2026", studiedOn: "2026-11-23", rangeFrom: "2026-03-02", rangeTo: "2026-03-20", targetTrades: 30 }),
    session({ id: "jan", name: "SLQ London · Jan 2026", studiedOn: "2026-11-10", rangeFrom: "2026-01-05", rangeTo: "2026-01-30", targetTrades: 20 }),
  ],
  trades: BACKTEST_TRADES,
  capped: false,
  gradesRead: true,
  instruments: [
    { symbol: "EURUSD", label: "EUR/USD" },
    { symbol: "USDCAD", label: "USD/CAD" },
  ],
  yourRiskPct: 1,
  timeZone: "Europe/London",
};
