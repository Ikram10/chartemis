/**
 * Execution ratings vs results (12 Dec 2026, 0036): do your own 1–5 execution stars follow the P&L
 * instead of how you executed? Average stars on winners, breakevens and losers, and a row per star
 * count (plus Not rated) with its win rate, net R, expectancy and % within the rules.
 *
 * - Over graded, rule-following trades only: discretionary trades are shown apart (Q140), ungraded
 *   ones have no stars to read.
 * - Result-based figures need R (non-negotiable 2): a trade with no R counts in its row's trade
 *   count but not in its win rate, net R or expectancy, and never in the winners / losers averages.
 * - Expectancy = sum of net R ÷ trades with R (Q74). Pure; the lab and the app share it.
 */
import { tradeResult } from "@chartemis/core";
import type { ExecutionBiasView, StarBreakdownRow } from "@/components/reports/execution-bias-card";

export interface BiasTrade {
  readonly r: number | null;
  readonly breakevenR?: number;
  readonly graded: boolean;
  readonly discretionary: boolean;
  readonly ruleBreak: boolean;
  readonly executionStars?: number | null;
}

const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const LABELS: readonly [number | null, string][] = [
  [5, "5 stars"],
  [4, "4 stars"],
  [3, "3 stars"],
  [2, "2 stars"],
  [1, "1 star"],
  [null, "Not rated"],
];

export function executionBiasView(trades: readonly BiasTrade[], breakevenR: number): ExecutionBiasView {
  const graded = trades.filter((t) => t.graded && !t.discretionary);
  const starsOf = (t: BiasTrade) => (typeof t.executionStars === "number" ? t.executionStars : null);
  const resultOf = (t: BiasTrade) => tradeResult(t.r, t.breakevenR ?? breakevenR);
  const bucket = (label: string, kind: "win" | "breakeven" | "loss") => {
    const own = graded.filter((t) => starsOf(t) !== null && t.r !== null && resultOf(t) === kind);
    return { label, trades: own.length, avgStars: mean(own.map((t) => starsOf(t)!)) };
  };
  const row = ([stars, label]: readonly [number | null, string]): StarBreakdownRow => {
    const own = graded.filter((t) => starsOf(t) === stars);
    const withR = own.filter((t) => t.r !== null);
    const netR = withR.length ? withR.reduce((s, t) => s + t.r!, 0) : null;
    return {
      key: stars === null ? "unrated" : String(stars),
      stars,
      label,
      trades: own.length,
      tradesWithR: withR.length,
      winRatePct: withR.length ? (withR.filter((t) => resultOf(t) === "win").length / withR.length) * 100 : null,
      netR,
      expectancyR: netR === null ? null : netR / withR.length,
      withinRulesPct: own.length ? (own.filter((t) => !t.ruleBreak).length / own.length) * 100 : null,
    };
  };
  return { winners: bucket("Winners", "win"), breakevens: bucket("Breakevens", "breakeven"), losers: bucket("Losers", "loss"), rows: LABELS.map(row) };
}

/** True once any graded, rule-following trade carries a rating: before that the card stays hidden. */
export const hasExecutionRatings = (trades: readonly BiasTrade[]) => trades.some((t) => t.graded && !t.discretionary && typeof t.executionStars === "number");
