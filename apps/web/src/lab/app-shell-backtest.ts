import { dateKeyIn, presentRuleHash, type BacktestBookmark } from "@chartemis/core";
import type { BacktestData, LiveSession } from "@/lib/backtest/data";
import { rangeLabel } from "@/lib/backtest/view";
import type { WorkbenchData } from "@/lib/backtest/workbench";
import { BACKTEST_TRADES, BT_ACCOUNT, CURRENT_RULE_IDS, RULES_V2, RULES_V3, SESSION_MAY, WORKBENCH_BALANCE, WORKBENCH_INSTRUMENT, WORKBENCH_SESSION_SIZING, WORKBENCH_SETTINGS } from "./backtest-data";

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
  fxRates: {},
  accountCurrency: "USD",
  chartZone: null,
  archived: false,
  rev: 3,
  hasTrades: true,
});

export const LAB_BACKTEST: BacktestData = {
  accounts: [{ id: ACCOUNT, name: BT_ACCOUNT, active: true, currency: "USD" }],
  models: [{ id: MODEL, name: "SLQ", archived: false }],
  // The lab's trades carry the template's model id ("slq") in their snapshots.
  presentHashes: new Map([[RULES_V2.id, presentRuleHash(RULES_V2)]]),
  presentRuleIds: new Map([[RULES_V2.id, CURRENT_RULE_IDS]]),
  sessions: [
    session({ id: "mar", name: "SLQ London · Mar 2026", studiedOn: "2026-11-23", rangeFrom: "2026-03-02", rangeTo: "2026-03-20", targetTrades: 30 }),
    session({ id: "jan", name: "SLQ London · Jan 2026", studiedOn: "2026-11-10", rangeFrom: "2026-01-05", rangeTo: "2026-01-30", targetTrades: 20 }),
  ],
  trades: BACKTEST_TRADES,
  capped: false,
  gradesRead: true,
  instruments: [
    { symbol: "EURUSD", label: "EUR/USD", valueCurrency: "USD" },
    { symbol: "USDCAD", label: "USD/CAD", valueCurrency: "USD" },
  ],
  yourRiskPct: 1,
  timeZone: "Europe/London",
};

/**
 * The session pages' data (Q194): the two approved sessions plus "SLQ London · May 2026", which spans
 * two rule sets. Only the session pages read it, so the Backtesting home keeps its approved figures.
 */
export const LAB_BACKTEST_SESSIONS: BacktestData = {
  ...LAB_BACKTEST,
  sessions: [
    // N02 (#174, H4 = A): empty session so pressing Enter on the first trade tests single-trade background masking.
    { ...session({ id: "single", name: "SLQ London · Single trade (sample)", studiedOn: "2026-12-13", rangeFrom: "2026-06-01", rangeTo: "2026-06-19", targetTrades: 20 }), hasTrades: false, rev: 1 },
    // V1.2 P0-4: a session on a GBP account with no USD rate yet, so EUR/USD can't be sized or costed.
    { ...session({ id: "apr", name: "SLQ London · Apr 2026", studiedOn: "2026-12-06", rangeFrom: "2026-04-06", rangeTo: "2026-04-24", targetTrades: 20 }), accountCurrency: "GBP", moneySymbol: "£", commissionPerLot: null, hasTrades: false, rev: 1 },
    session({ id: "may", name: "SLQ London · May 2026", studiedOn: "2026-11-18", rangeFrom: "2026-05-04", rangeTo: "2026-05-13", targetTrades: 20 }),
    ...LAB_BACKTEST.sessions,
  ],
  trades: [...LAB_BACKTEST.trades, ...SESSION_MAY],
};

/** `?rules=edited` (Q193): SLQ edited after the last grade, so nothing is graded on its present rules yet. */
export const LAB_BACKTEST_EDITED: BacktestData = { ...LAB_BACKTEST, presentHashes: new Map([[RULES_V3.id, presentRuleHash(RULES_V3)]]) };

/**
 * A sample session's workbench (6B-ii twin): EUR/USD on the London/NY FX template, sized on a flat
 * $100,000 (no balance events), starting on the session's latest trade. Nothing is saved.
 */
export function labWorkbench(id: string): WorkbenchData | null {
  const s = LAB_BACKTEST_SESSIONS.sessions.find((x) => x.id === id);
  if (!s) return null;
  const last = LAB_BACKTEST_SESSIONS.trades.filter((t) => t.session === id).at(-1);
  return {
    sessionId: s.id,
    accountCurrency: s.accountCurrency ?? "USD",
    moneySymbol: s.moneySymbol,
    baseBalance: WORKBENCH_BALANCE,
    events: [],
    instruments: [WORKBENCH_INSTRUMENT],
    defaultSymbol: WORKBENCH_INSTRUMENT.symbol,
    settings: WORKBENCH_SETTINGS,
    riskCapPct: WORKBENCH_SETTINGS.risk.maxRiskPct,
    sizing: { riskPct: s.riskPct, commissionPerLot: s.commissionPerLot, rates: s.fxRates },
    range: { from: s.rangeFrom, to: s.rangeTo, label: rangeLabel(s.rangeFrom, s.rangeTo) },
    startDate: last ? dateKeyIn(new Date(last.openedAt), s.chartZone ?? LAB_BACKTEST.timeZone) : s.rangeFrom,
    opens: LAB_BACKTEST_SESSIONS.trades.filter((t) => t.session === id).map((t) => new Date(t.openedAt).getTime()),
    chartZone: s.chartZone,
    needsInstrument: false,
    blocked: null,
    // Sample: the session's earlier EUR/USD stops, 4–8 pips (median 6), for the stop-size check (V1.2 P2).
    stopDistances: { [WORKBENCH_INSTRUMENT.symbol]: [0.0004, 0.0005, 0.0006, 0.0007, 0.0008] },
  };
}

/**
 * N06 (#181): the March session's sample replay bookmark (`/lab/app-shell/backtest/mar/bookmark`), in
 * the session's own zone (no chart zone set, so yours: London). Nothing is saved in the lab.
 */
export const LAB_BOOKMARK: BacktestBookmark = {
  at: "2026-03-17T10:35",
  zone: LAB_BACKTEST.timeZone,
  symbol: "EURUSD",
  timeframe: "M5",
  chartUrl: "https://www.tradingview.com/chart/",
  skipped: [
    { at: "2026-03-17T08:10", note: "Asia low swept, but no displacement before 08:30" },
    { at: "2026-03-17T09:45", note: "Second sweep into the 1.0720 pool; spread too wide" },
  ],
  next: "London sweep of the Asia low into 1.0720",
  openTrade: { direction: "long", entry: 1.0688, plan: "exit at 1.0740 or 15:00" },
};
