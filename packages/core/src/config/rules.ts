/**
 * Chartemis rules config — the single source of every rule value in the app.
 *
 * Every value is copied from the project docs and carries `src`, the doc section it came from.
 * NEVER add a value here that is not in a doc. If a doc is silent or contradictory, stop and ask.
 * Prop-firm limits are not rules: they are per-account data (account_rules, Phase 2).
 *
 * Docs (docs/trading/): playbook.md · audit_rubric.md v3.5 · risk_management.md v4
 */

export const RULES_VERSION = "2026-11-23.1";

export type Sourced<T> = { readonly value: T; readonly src: string };

const s = <T>(value: T, src: string): Sourced<T> => ({ value, src });

export type ModelId = "slq" | "smc" | "smc 2.0";
export type Pair = "EURUSD" | "USDCAD";

export const RULES = {
  version: RULES_VERSION,

  risk: {
    /** Max risk per trade, % of balance. */
    maxRiskPct: s(1, "risk_management.md §1"),
    /** Discretion trades (outside the playbook). */
    discretionRiskPct: s(0.5, "risk_management.md §1; playbook.md §8"),
    /** Limit orders only — no market chasing. */
    orderType: s("limit" as const, "risk_management.md §1"),
    /** Stop placed with the order and never widened. */
    stopNeverWidened: s(true, "risk_management.md §1"),
    /** Stop trading for the day at this realised loss, %. */
    dailyStopPct: s(-2, "risk_management.md §3"),
    /** Max trades per day across both pairs. */
    maxTradesPerDay: s(3, "risk_management.md §3"),
    /** Max combined open risk across EUR/USD and USD/CAD, %. */
    maxCombinedOpenRiskPct: s(1, "risk_management.md §3"),
    /**
     * Drawdown rule: cut to 0.5% after −5% from the equity peak; back to 1% once half of the
     * deepest drawdown reached is recovered (deepest −5% → restore at −2.5%; deepest −8% → −4%) and
     * equity is better than −5%. The deepest resets at a new peak; −5% again cuts again (Q3, Q82).
     * Applied by `drawdownRiskState`.
     */
    drawdown: s(
      {
        triggerPct: -5,
        reducedRiskPct: 0.5,
        restoreWhenRecoveredFraction: 0.5,
        recoveredFractionOf: "deepest-drawdown" as const,
      },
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
  /**
   * Price size of one pip. Not stated in the trading docs: it is the market convention for
   * 4-decimal pairs. EUR/USD is confirmed by fixtures.md (19 Nov: 1.08425 → 1.08525 = 10.0 pips).
   */
  pipSize: s(
    { EURUSD: 0.0001, USDCAD: 0.0001 } as Record<Pair, number>,
    "market convention; fixtures.md 19 Nov trade (EUR/USD); USD/CAD to be confirmed by Ikram",
  ),

  news: {
    /**
     * Releases the rules act on, US (USD) only. Each is matched by calendar line-item name
     * (case-insensitive patterns); line items released at the same time are one release.
     * What counts is Ikram's (18 Nov 2026, handoff Q31): CPI incl. Core CPI; NFP = payrolls;
     * FOMC = rate decision / statement / press conference (not minutes or speeches); Retail
     * Sales incl. core variants; Core PCE incl. headline PCE.
     */
    releases: s(
      {
        // Cleveland Fed median CPI is its own release, not CPI or Core CPI (handoff Q42).
        CPI: { blocks: "session", patterns: ["^(?!.*\\bcleveland\\b).*\\bCPI\\b", "^(?!.*\\bcleveland\\b).*\\bconsumer\\s+price\\s+index\\b"] },
        // Payrolls only: ADP's private payrolls estimate is a different release.
        NFP: { blocks: "session", patterns: ["\\bNFP\\b", "^(?!.*\\bADP\\b).*\\bnon[-\\s]?farm\\s+(employment\\s+change|payrolls)\\b"] },
        FOMC: {
          blocks: "session",
          patterns: ["\\bfederal\\s+funds\\s+rate\\b", "\\bfed\\s+interest\\s+rate\\s+decision\\b", "\\bFOMC\\s+statement\\b", "\\bFOMC\\s+press\\s+conference\\b"],
        },
        "Retail Sales": { blocks: "window", patterns: ["\\bretail\\s+sales\\b", "\\bretail\\s+control\\b"] },
        // The monthly PCE release; GDP's quarterly PCE line items (q/q) are not it.
        "Core PCE": {
          blocks: "window",
          patterns: ["^(?!.*\\bq/?q\\b)(?!.*\\bqoq\\b).*\\bPCE\\b", "^(?!.*\\bq/?q\\b)(?!.*\\bqoq\\b).*\\bpersonal\\s+consumption\\s+expenditures?\\b"],
        },
      } as const,
      "risk_management.md §4 (Ikram, 18 Nov 2026)",
    ),
    /** Release currency the rules apply to. */
    ruleCurrency: s("USD" as const, "risk_management.md §4 (US releases only)"),
    /** No new entries from N min before to N min after Retail Sales / Core PCE, wherever the release falls. */
    windowMinutes: s(15, "risk_management.md §4"),
    /** Cancel unfilled limits this many minutes before a release, or at the start of a blocked session if earlier. */
    cancelPendingMinutesBefore: s(15, "risk_management.md §4"),
    /** A blocking release in the London Lull or after the New York close blocks the New York session that day. */
    lullOrAfterCloseBlocks: s("newYork" as const, "risk_management.md §4 (Ikram, 18 Nov 2026)"),
    /** Warnings, not rules: shown, never blocking. Promotion of the non-US ones to rules is pending Ikram's decision. */
    warnings: s(
      {
        "FOMC minutes or Fed speech": {
          currencies: ["USD"],
          patterns: ["\\bFOMC\\s+(meeting\\s+)?minutes\\b", "\\b(FOMC|Fed|Powell)\\b.*\\b(speaks|speech|testifies|testimony)\\b"],
        },
        "ECB or BoC rate decision": {
          currencies: ["EUR", "CAD"],
          patterns: ["\\bmain\\s+refinancing\\s+rate\\b", "\\bdeposit\\s+facility\\s+rate\\b", "\\bovernight\\s+rate\\b", "\\b(ECB|BoC)\\b.*\\b(press\\s+conference|rate\\s+statement|monetary\\s+policy\\s+statement)\\b", "\\binterest\\s+rate\\s+decision\\b"],
        },
        "Euro-area or Canadian CPI": { currencies: ["EUR", "CAD"], patterns: ["\\bCPI\\b", "\\bHICP\\b"] },
        "Euro-area or Canadian jobs": { currencies: ["EUR", "CAD"], patterns: ["\\bemployment\\s+change\\b", "\\bunemployment\\s+rate\\b"] },
      } as const,
      "risk_management.md §4 Warnings (Ikram, 18 Nov 2026)",
    ),
  },

  /** One emotion tag per trade (master-plan §1 Psychology; list by Ikram, 18 Nov 2026). */
  emotions: s(
    {
      positive: ["Calm", "Focused", "Confident", "Patient"],
      negative: ["Anxious", "Frustrated", "Impatient", "FOMO", "Overconfident", "Fearful", "Tired", "Bored"],
    } as const,
    "master-plan.md §1 Psychology (Ikram, 18 Nov 2026)",
  ),
} as const;

export type Rules = typeof RULES;
export type Emotion = (typeof RULES.emotions.value)[keyof typeof RULES.emotions.value][number];
