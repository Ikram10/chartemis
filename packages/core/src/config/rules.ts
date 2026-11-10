/**
 * Chartemis rules config — the single source of every rule value in the app.
 *
 * Every value is copied from the project docs and carries `src`, the doc section it came from.
 * NEVER add a value here that is not in a doc. Gaps stay `null` and are tracked as open
 * questions in trading/chartemis_spec.md §8 (e.g. Q3 FTMO limits).
 *
 * Docs: playbook.md · audit_rubric.md v3.2 · risk_management.md v4
 */

export const RULES_VERSION = "2026-11-10.1";

export type Sourced<T> = { readonly value: T; readonly src: string };

const s = <T>(value: T, src: string): Sourced<T> => ({ value, src });

export type ModelId = "slq" | "smc" | "smc 2.0";
export type Pair = "EURUSD" | "USDCAD";

export const RULES = {
  version: RULES_VERSION,

  risk: {
    /** Max risk per trade, % of balance (base balance pending Q4). */
    maxRiskPct: s(1, "risk_management.md §1"),
    /** Discretion trades (outside the playbook). */
    discretionRiskPct: s(0.5, "risk_management.md §1; playbook.md §8"),
    /** Limit orders only — no market chasing. */
    orderType: s("limit" as const, "risk_management.md §1"),
    /** Stop placed with the order and never widened. */
    stopNeverWidened: s(true, "risk_management.md §1"),
    /** Stop trading for the day at this realised loss, % (base balance pending Q4). */
    dailyStopPct: s(-2, "risk_management.md §3"),
    /** Max trades per day across both pairs (what counts as a trade pending Q5). */
    maxTradesPerDay: s(3, "risk_management.md §3"),
    /** Max combined open risk across EUR/USD and USD/CAD, % (pending-order treatment pending Q5). */
    maxCombinedOpenRiskPct: s(1, "risk_management.md §3"),
    /** Drawdown rule: cut to 0.5% after −5% from equity peak; back to 1% once half is recovered (−2.5%). */
    drawdown: s(
      { triggerPct: -5, reducedRiskPct: 0.5, restoreAtPct: -2.5 },
      "risk_management.md §3",
    ),
  },

  /** Minimum available R before entry, by model. */
  minR: s({ slq: 2, smc: 5, "smc 2.0": 5 } as Record<ModelId, number>, "risk_management.md §2"),

  /** Lot size: lots = (balance × risk %) ÷ (SL pips × pip value per lot). */
  pipValuePerLot: s(
    {
      EURUSD: { kind: "fixed", usd: 10 },
      USDCAD: { kind: "quoteDivided", numeratorUsd: 10, note: "pip value = $10 ÷ USD/CAD rate" },
    } as const,
    "risk_management.md §1",
  ),
  pipSize: s({ EURUSD: 0.0001, USDCAD: 0.0001 } as Record<Pair, number>, "risk_management.md §1 (pip-based sizing)"),

  news: {
    /** No trading the session that contains these releases (FOMC timing pending Q6). */
    blockedSessionEvents: s(["CPI", "NFP", "FOMC"] as const, "risk_management.md §4"),
    /** No new entries from N min before to N min after these releases. */
    windowEvents: s(["Retail Sales", "Core PCE"] as const, "risk_management.md §4"),
    windowMinutes: s(15, "risk_management.md §4"),
    /** Cancel unfilled limits this many minutes before a release. */
    cancelPendingMinutesBefore: s(15, "risk_management.md §4"),
  },

  /** Prop-firm limits — NOT in the docs yet. Entered by you (Q3), never guessed. */
  ftmo: s(
    { program: null, dailyLossPct: null, maxLossPct: null, dayResetTz: "Europe/Prague" } as {
      program: string | null;
      dailyLossPct: number | null;
      maxLossPct: number | null;
      dayResetTz: string;
    },
    "pending Q3 (dayResetTz: FTMO day resets at midnight Prague time)",
  ),
} as const;

export type Rules = typeof RULES;
