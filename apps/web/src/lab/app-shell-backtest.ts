import { dateKeyIn } from "@chartemis/core";
import type { BacktestData, LiveSession } from "@/lib/backtest/data";
import { rangeLabel } from "@/lib/backtest/view";
import type { WorkbenchData } from "@/lib/backtest/workbench";
import { BACKTEST_TRADES, BT_ACCOUNT, WORKBENCH_BALANCE, WORKBENCH_INSTRUMENT, WORKBENCH_SESSION_SIZING, WORKBENCH_SETTINGS } from "./backtest-data";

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

/**
 * A sample session's workbench (6B-ii twin): EUR/USD on the London/NY FX template, sized on a flat
 * $100,000 (no balance events), starting on the session's latest trade. Nothing is saved.
 */
export function labWorkbench(id: string): WorkbenchData | null {
  const s = LAB_BACKTEST.sessions.find((x) => x.id === id);
  if (!s) return null;
  const last = LAB_BACKTEST.trades.filter((t) => t.session === id).at(-1);
  return {
    sessionId: s.id,
    accountCurrency: "USD",
    moneySymbol: "$",
    baseBalance: WORKBENCH_BALANCE,
    events: [],
    instruments: [WORKBENCH_INSTRUMENT],
    defaultSymbol: WORKBENCH_INSTRUMENT.symbol,
    settings: WORKBENCH_SETTINGS,
    riskCapPct: WORKBENCH_SETTINGS.risk.maxRiskPct,
    sizing: { riskPct: s.riskPct, commissionPerLot: s.commissionPerLot },
    range: { from: s.rangeFrom, to: s.rangeTo, label: rangeLabel(s.rangeFrom, s.rangeTo) },
    startDate: last ? dateKeyIn(new Date(last.openedAt), LAB_BACKTEST.timeZone) : s.rangeFrom,
    blocked: null,
  };
}
