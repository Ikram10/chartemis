import { DEFAULT_BREAKEVEN_R } from "@chartemis/core";
import type { ExecutionBiasView } from "@/components/reports/execution-bias-card";
import { executionBiasView } from "@/lib/reports/execution-bias";
import { FIXTURE_TRADES } from "./fixtures";

/**
 * Lab-only sample execution star ratings for the 12-trade fixture month (12 Dec 2026).
 * Claude wires `trade_reviews.execution_stars` (migration 0036) for live data after lab approval.
 * Includes rated trades (1–5) and one unrated graded trade (`12-nov`) so both states show in lab
 * tables and cards; `19-nov` stays ungraded.
 */
export const LAB_EXECUTION_STARS: Readonly<Record<string, number | null>> = {
  "2026-11-02": 4, // +0.94R, 4/5 clean win
  "2026-11-03": 2, // -1.06R, 3/5 rule break loss
  "2026-11-05": 5, // +3.95R, 5/5 A+ win
  "2026-11-06": 4, // -0.05R, 5/5 A+ breakeven
  "2026-11-09": 3, // -1.06R, 4/5 clean loss
  "2026-11-11": 4, // -0.05R, 5/5 A+ breakeven
  "2026-11-12": null, // +4.18R, 5/5 A+ win — intentionally unrated to show laurel-only row
  "2026-11-13": 4, // -0.06R, 5/5 A+ breakeven
  "2026-11-16": 2, // -1.05R, 4/5 rule break (hard rule missed)
  "2026-11-17": 5, // +3.94R, 5/5 A+ win
  "2026-11-18": 3, // -1.06R, 5/5 A+ loss
  "2026-11-19": null, // ungraded
};

/** Resolve a fixture trade's sample execution rating by ISO date (`2026-11-17`), slug (`17-nov`), or dateLabel (`Tue, 17 Nov 2026`). */
export function labExecutionStarsFor(key: string): number | null | undefined {
  if (key in LAB_EXECUTION_STARS) return LAB_EXECUTION_STARS[key];
  const m = /(\d{1,2})[- ]nov\b/i.exec(key);
  if (m) {
    const iso = `2026-11-${m[1]!.padStart(2, "0")}`;
    if (iso in LAB_EXECUTION_STARS) return LAB_EXECUTION_STARS[iso];
  }
  return undefined;
}

/** The fixture month through the live builder (graded trades with their sample stars). */
function buildFixtureBiasView(): ExecutionBiasView {
  return executionBiasView(
    FIXTURE_TRADES.map((t) => ({ r: t.r, graded: t.reviewed, discretionary: false, ruleBreak: t.ruleBreak, executionStars: LAB_EXECUTION_STARS[t.openedAt.slice(0, 10)] ?? null })),
    DEFAULT_BREAKEVEN_R,
  );
}

/** Fixture-month bias view (labelled Sample; < 10 rated trades per side). */
export const LAB_EXECUTION_BIAS: ExecutionBiasView = buildFixtureBiasView();

/**
 * Sample high-count bias state (`/lab/reports/grades?bias=sample`, labelled Sample) demonstrating
 * the triggered outcome-bias warning once both winners and losers reach n >= 10.
 */
export const LAB_EXECUTION_BIAS_SAMPLE: ExecutionBiasView = {
  winners: { label: "Winners", trades: 14, avgStars: 4.3 },
  breakevens: { label: "Breakevens", trades: 6, avgStars: 3.5 },
  losers: { label: "Losers", trades: 12, avgStars: 3.1 },
  rows: [
    // Two more graded trades have no R, so only the rule figure reaches the ten-trade threshold.
    { key: "5", stars: 5, label: "5 stars", trades: 10, tradesWithR: 8, winRatePct: 75, netR: 14.2, expectancyR: 1.78, withinRulesPct: 100 },
    { key: "4", stars: 4, label: "4 stars", trades: 11, tradesWithR: 11, winRatePct: 55, netR: 5.4, expectancyR: 0.49, withinRulesPct: 91 },
    { key: "3", stars: 3, label: "3 stars", trades: 7, tradesWithR: 7, winRatePct: 29, netR: -1.8, expectancyR: -0.26, withinRulesPct: 71 },
    { key: "2", stars: 2, label: "2 stars", trades: 5, tradesWithR: 5, winRatePct: 0, netR: -4.9, expectancyR: -0.98, withinRulesPct: 20 },
    { key: "1", stars: 1, label: "1 star", trades: 1, tradesWithR: 1, winRatePct: 0, netR: -1.1, expectancyR: -1.1, withinRulesPct: 0 },
    { key: "unrated", stars: null, label: "Not rated", trades: 3, tradesWithR: 3, winRatePct: 67, netR: 2.6, expectancyR: 0.87, withinRulesPct: 100 },
  ],
};
