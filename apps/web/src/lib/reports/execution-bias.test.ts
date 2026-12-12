import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ExecutionBiasCard } from "@/components/reports/execution-bias-card";
import { LAB_EXECUTION_BIAS } from "@/lab/execution-stars-fixtures";
import { executionBiasView, hasExecutionRatings, type BiasTrade } from "./execution-bias";

const t = (r: number | null, executionStars: number | null, rest: Partial<BiasTrade> = {}): BiasTrade => ({ r, executionStars, graded: true, discretionary: false, ruleBreak: false, ...rest });

describe("executionBiasView", () => {
  it("averages stars on winners, breakevens and losers, rated trades with R only", () => {
    const v = executionBiasView([t(2, 5), t(1, 4), t(0.05, 3), t(-1, 2), t(-1, null), t(null, 1)], 0.1);
    expect(v.winners).toEqual({ label: "Winners", trades: 2, avgStars: 4.5 });
    expect(v.breakevens).toEqual({ label: "Breakevens", trades: 1, avgStars: 3 });
    expect(v.losers).toEqual({ label: "Losers", trades: 1, avgStars: 2 });
  });

  it("a row per star count: a no-R trade counts in trades but not in result figures", () => {
    const v = executionBiasView([t(2, 1), t(null, 1), t(-1, 1, { ruleBreak: true })], 0.1);
    const one = v.rows.find((r) => r.stars === 1)!;
    expect(one).toMatchObject({ trades: 3, netR: 1, expectancyR: 0.5, winRatePct: 50 });
    expect(one.withinRulesPct).toBeCloseTo(66.67, 1);
    expect(v.rows.find((r) => r.stars === 5)).toMatchObject({ trades: 0, netR: null, expectancyR: null, winRatePct: null, withinRulesPct: null });
  });

  it("keeps the outcome sample separate when only one of ten graded trades has R", () => {
    const trades = [t(1, 5), ...Array.from({ length: 9 }, () => t(null, 5, { ruleBreak: true }))];
    const view = executionBiasView(trades, 0.1);
    const row = view.rows.find((r) => r.stars === 5);
    expect(row).toMatchObject({ trades: 10, tradesWithR: 1, winRatePct: 100, netR: 1, expectancyR: 1, withinRulesPct: 10 });
    const html = renderToStaticMarkup(createElement(ExecutionBiasCard, { view }));
    expect(html).toContain("1 with R");
    expect(html).toMatch(/<td[^>]*text-muted-foreground[^>]*>100%<\/td>/);
    expect(html).not.toMatch(/<td[^>]*text-muted-foreground[^>]*>10%<\/td>/);
  });

  it("leaves out ungraded and discretionary trades (Q140)", () => {
    const v = executionBiasView([t(2, 5, { graded: false }), t(2, 5, { discretionary: true })], 0.1);
    expect(v.winners.trades).toBe(0);
    expect(v.rows.every((r) => r.trades === 0)).toBe(true);
    expect(hasExecutionRatings([t(2, 5, { discretionary: true })])).toBe(false);
    expect(hasExecutionRatings([t(2, 5)])).toBe(true);
  });

  it("each trade's own breakeven band", () => {
    expect(executionBiasView([t(0.2, 4, { breakevenR: 0.25 })], 0.1).breakevens.trades).toBe(1);
  });

  it("the fixture month: winners 4.7 (3), breakevens 4.0 (3), losers 2.5 (4); 12 Nov graded, not rated", () => {
    expect(LAB_EXECUTION_BIAS.winners.trades).toBe(3);
    expect(LAB_EXECUTION_BIAS.winners.avgStars).toBeCloseTo(14 / 3, 9);
    expect(LAB_EXECUTION_BIAS.breakevens).toEqual({ label: "Breakevens", trades: 3, avgStars: 4 });
    expect(LAB_EXECUTION_BIAS.losers).toEqual({ label: "Losers", trades: 4, avgStars: 2.5 });
    expect(LAB_EXECUTION_BIAS.rows.find((r) => r.stars === null)!.trades).toBe(1);
  });
});
