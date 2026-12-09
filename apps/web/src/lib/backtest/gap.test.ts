import { describe, expect, it } from "vitest";
import type { DriftRow } from "@chartemis/core";
import { LAB_COMPARE_INPUT } from "@/lab/backtest-data";
import { compareView } from "./compare";
import { gapBreakdown, type GapTrade } from "./gap";

/** A trade graded on one group with rules "a" and "b". */
const trade = (id: string, r: number | null, a: "met" | "missed", b: "met" | "missed" = "met", discretionary = false): GapTrade =>
  ({
    id,
    direction: "long",
    openedAt: "2026-03-02T08:00:00Z",
    closedAt: "2026-03-02T09:00:00Z",
    r,
    snapshot: {
      discretionary,
      r,
      groups: [{ id: "g", title: "G", graded: true, rules: [{ id: "a", text: "Rule A", kind: "check", result: a }, { id: "b", text: "Rule B", kind: "check", result: b }] }],
    },
  }) as unknown as GapTrade;

const rate = (met: number, decided: number) => ({ met, decided, ratePct: decided ? (met / decided) * 100 : null });
const row = (ruleId: string, live: [number, number], bt: [number, number], lowSample = false): DriftRow => {
  const l = rate(...live);
  const b = rate(...bt);
  return { ruleId, text: `Rule ${ruleId.toUpperCase()}`, live: l, backtest: b, deltaPts: l.ratePct! - b.ratePct!, lowSample, retired: false };
};

describe("gap breakdown (audit P1-1)", () => {
  // Backtest: rule A kept on +2R, +1R (avg 1.5), missed on −1R, −1R (avg −1): a miss costs −2.5R.
  const backtest = [trade("1", 2, "met"), trade("2", 1, "met"), trade("3", -1, "missed"), trade("4", -1, "missed")];

  it("prices a rule by the extra live miss rate × the backtest's missed − kept average, and adds up exactly", () => {
    // A missed 50% in backtest, 75% live: +25 points × −2.5R = −0.625R per trade.
    const g = gapBreakdown({ backtest, backtestRawR: 0.25, liveR: -0.6, frictionR: 0.1, drift: [row("a", [1, 4], [2, 4])] })!;
    expect(g.steps.map((s) => s.key)).toEqual(["friction", "rule:a", "variance"]);
    expect(g.steps[0]!.r).toBe(-0.1);
    expect(g.steps[1]!.r).toBeCloseTo(-0.625, 10);
    expect(g.steps[1]!.rule).toMatchObject({ liveMissPct: 75, backtestMissPct: 50, perMissR: -2.5 });
    expect(g.steps[2]!.r).toBeCloseTo(-0.6 - 0.25 + 0.1 + 0.625, 10);
    expect(g.startR + g.steps.reduce((a, s) => a + s.r, 0)).toBeCloseTo(g.endR, 10);
  });

  it("a rule with no missed (or no kept) backtest trade has no effect to price: it falls into the remainder", () => {
    // Rule B is met on every backtest trade.
    const g = gapBreakdown({ backtest, backtestRawR: 0.25, liveR: 0, frictionR: 0, drift: [row("b", [2, 4], [4, 4])] })!;
    expect(g.steps.map((s) => s.key)).toEqual(["variance"]);
    expect(g.steps[0]!.r).toBeCloseTo(-0.25, 10);
  });

  it("no friction step at 0R; a rule kept equally adds nothing; discretionary and no-R trades never price a rule", () => {
    const withNoise = [...backtest, trade("5", null, "met"), trade("6", 9, "met", "met", true)];
    const g = gapBreakdown({ backtest: withNoise, backtestRawR: 0.25, liveR: 0.25, frictionR: 0, drift: [row("a", [2, 4], [2, 4])] })!;
    expect(g.steps.map((s) => s.key)).toEqual(["variance"]);
    expect(g.steps[0]!.r).toBe(0);
  });

  it("past five rules the rest are summed; low samples are marked", () => {
    const many = ["a", "b", "c", "d", "e", "f", "g"];
    const bt = [0, 1, 2, 3].flatMap((i) => many.map((id) => ({ ...trade(`${id}${i}`, i < 2 ? 1 : -1, "met"), snapshot: { discretionary: false, r: i < 2 ? 1 : -1, groups: [{ id: "g", title: "G", graded: true, rules: [{ id, text: id, kind: "check", result: i < 2 ? "met" : "missed" }] }] } }) as unknown as GapTrade));
    const drift = many.map((id, k) => row(id, [4 - (k % 3) - 1, 8], [4, 8], id === "g"));
    const g = gapBreakdown({ backtest: bt, backtestRawR: 0, liveR: -1, frictionR: 0, drift })!;
    expect(g.steps.filter((s) => s.key.startsWith("rule:"))).toHaveLength(5);
    const other = g.steps.find((s) => s.key === "other-rules")!;
    expect(other.label).toMatch(/other rule/);
    expect(g.startR + g.steps.reduce((a, s) => a + s.r, 0)).toBeCloseTo(g.endR, 10);
  });

  it("prices with R as graded (the snapshot's), not the trade's R today, as the drift counts", () => {
    // Trade 1 was edited after grading: its R today is −5R, but it was graded at +2R.
    const edited = [{ ...backtest[0]!, r: -5 } as unknown as GapTrade, ...backtest.slice(1)];
    const g = gapBreakdown({ backtest: edited, backtestRawR: 0.25, liveR: -0.6, frictionR: 0, drift: [row("a", [1, 4], [2, 4])] })!;
    expect(g.steps.find((s) => s.key === "rule:a")!.rule!.perMissR).toBeCloseTo(-2.5, 10);
  });

  it("a priced rule under 0.005R joins the other rules, never the variance", () => {
    // 1 point more missed live × −0.25R = −0.0025R.
    const tiny = [trade("1", 0.25, "met"), trade("2", 0, "missed")];
    const g = gapBreakdown({ backtest: tiny, backtestRawR: 0.125, liveR: 0, frictionR: 0, drift: [row("a", [49, 100], [50, 100])] })!;
    expect(g.steps.map((s) => s.key)).toEqual(["other-rules", "variance"]);
    expect(g.steps[0]!.r).toBeCloseTo(-0.0025, 10);
  });

  it("is null when a side has no expectancy", () => {
    expect(gapBreakdown({ backtest, backtestRawR: null, liveR: 0, frictionR: 0, drift: [] })).toBeNull();
    expect(gapBreakdown({ backtest, backtestRawR: 0, liveR: null, frictionR: 0, drift: [] })).toBeNull();
  });

  it("on the lab sample, the steps run from the raw backtest expectancy to live expectancy", () => {
    const v = compareView(LAB_COMPARE_INPUT, { friction: "0.05" });
    const g = v.gap!;
    expect(g.startR).toBeCloseTo(v.backtest.expectancyR! + 0.05, 10);
    expect(g.endR).toBe(v.live.expectancyR);
    expect(g.steps[0]!.key).toBe("friction");
    expect(g.startR + g.steps.reduce((a, s) => a + s.r, 0)).toBeCloseTo(g.endR, 10);
  });
});
