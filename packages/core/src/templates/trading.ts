/**
 * Ikram's trading settings as the "London/NY FX" template (3R-ii-a). Every value comes from the
 * trading docs, with its source; nothing here is a rule the app applies by itself. A user copies
 * this into their own settings, then owns it.
 */

import type { Instrument, TradingSettings } from "../settings/types";

const hm = (h: number, m = 0) => h * 60 + m;

export const TRADING_TEMPLATE_KEY = "london-ny-fx" as const;

/** Where each value comes from. */
export const TRADING_TEMPLATE_SOURCES = {
  maxRiskPct: "risk_management.md §1",
  discretionRiskPct: "risk_management.md §1; playbook.md §8",
  orderType: "risk_management.md §1",
  stopNeverWidened: "risk_management.md §1",
  dailyStopPct: "risk_management.md §3",
  maxTradesPerDay: "risk_management.md §3",
  maxOpenRiskPct: "risk_management.md §3 (combined open risk across EUR/USD and USD/CAD)",
  drawdown: "risk_management.md §3 (Q3, Q82)",
  clock: "playbook.md §1: UK time, anchored to New York",
  executionWindows: "audit_rubric.md §4 Execution Window",
  news: "risk_management.md §4 (Ikram, 18 Nov 2026)",
} as const;

export const TRADING_TEMPLATE_LONDON_NY: TradingSettings = {
  timeZone: "Europe/London",
  anchorZone: "America/New_York",
  risk: {
    maxRiskPct: 1,
    discretionRiskPct: 0.5,
    dailyStopPct: -2,
    maxTradesPerDay: 3,
    maxOpenRiskPct: 1,
    drawdown: { triggerPct: -5, reducedRiskPct: 0.5, restoreFraction: 0.5 },
    orderType: "limit",
    stopNeverWidened: true,
  },
  sessions: [
    { id: "asia", label: "Asia", start: hm(1), end: hm(5), entriesAllowed: false, src: "playbook.md §1" },
    { id: "frankfurt", label: "Frankfurt", start: hm(5), end: hm(7), entriesAllowed: false, src: "playbook.md §3 Liquidity & Sessions" },
    { id: "london", label: "London", start: hm(7), end: hm(10), entriesAllowed: true, src: "playbook.md §1" },
    { id: "lull", label: "London Lull", start: hm(10), end: hm(12), entriesAllowed: false, src: "playbook.md §1 (no entries)" },
    { id: "newYork", label: "New York", start: hm(12), end: hm(16), entriesAllowed: true, src: "playbook.md §1" },
  ],
  executionWindows: [
    { id: "7 - 8am", label: "7 - 8am", sessionId: "london", start: hm(7), end: hm(8) },
    { id: "8 - 9am", label: "8 - 9am", sessionId: "london", start: hm(8), end: hm(9) },
    { id: "9 - 10am", label: "9 - 10am", sessionId: "london", start: hm(9), end: hm(10) },
    { id: "12 - 1pm", label: "12 - 1pm", sessionId: "newYork", start: hm(12), end: hm(13) },
    { id: "1 - 2pm", label: "1 - 2pm", sessionId: "newYork", start: hm(13), end: hm(14) },
    { id: "2 - 3pm", label: "2 - 3pm", sessionId: "newYork", start: hm(14), end: hm(15) },
    { id: "3 - 4pm", label: "3 - 4pm", sessionId: "newYork", start: hm(15), end: hm(16) },
  ],
  news: {
    releases: [
      { key: "us-cpi", mode: "session", minutes: null },
      { key: "us-nfp", mode: "session", minutes: null },
      { key: "us-fomc", mode: "session", minutes: null },
      { key: "us-retail-sales", mode: "window", minutes: 15 },
      { key: "us-pce", mode: "window", minutes: 15 },
      { key: "fomc-minutes-speeches", mode: "warn", minutes: null },
      { key: "ecb-boc-rates", mode: "warn", minutes: null },
      { key: "eu-ca-cpi", mode: "warn", minutes: null },
      { key: "eu-ca-jobs", mode: "warn", minutes: null },
    ],
    cancelPendingMinutesBefore: 15,
    // A blocking release in the London Lull or after the New York close blocks New York that day.
    lateRelease: { fromSessionId: "lull", blocksSessionId: "newYork" },
  },
};

/**
 * Ikram's two instruments. Pip values: risk_management.md §1. Pip size 0.0001 is market convention
 * for 4-decimal pairs, not in the trading docs: EUR/USD is confirmed by fixtures.md (19 Nov:
 * 1.08425 → 1.08525 = 10.0 pips), USD/CAD by Ikram (Q4, 26 Nov 2026: keep 0.0001).
 */
export const INSTRUMENTS_TEMPLATE_LONDON_NY: readonly Instrument[] = [
  { id: "EURUSD", symbol: "EURUSD", label: "EUR/USD", assetClass: "forex", pipSize: 0.0001, pipValue: { kind: "fixed", amount: 10 }, src: "risk_management.md §1" },
  {
    id: "USDCAD",
    symbol: "USDCAD",
    label: "USD/CAD",
    assetClass: "forex",
    pipSize: 0.0001,
    pipValue: { kind: "quoteDivided", amount: 10 },
    src: "risk_management.md §1 (pip value = $10 ÷ USD/CAD rate); pip size 0.0001, Ikram (Q4, 26 Nov 2026)",
  },
];

/** Ikram's minimum reward per model, R (risk_management.md §2). */
export const MIN_R_TEMPLATE = { slq: 2, smc: 5, "smc-2-0": 5, src: "risk_management.md §2" } as const;

/** The template instrument for a symbol (lab and tests). */
export const templateInstrument = (symbol: string): Instrument => {
  const i = INSTRUMENTS_TEMPLATE_LONDON_NY.find((x) => x.symbol === symbol);
  if (!i) throw new RangeError(`No template instrument for ${symbol}`);
  return i;
};
