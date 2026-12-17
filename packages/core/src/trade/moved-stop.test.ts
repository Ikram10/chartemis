import { describe, expect, it } from "vitest";
import { likelyMovedStop, smallestAllowedRiskPct } from "./moved-stop";

const ikram = { maxRiskPct: 1, discretionRiskPct: 0.5, drawdown: { triggerPct: -5, reducedRiskPct: 0.5, restoreFraction: 0.5 } };

describe("smallestAllowedRiskPct", () => {
  it("takes the lowest cap that is on, the discretionary cap and drawdown cut included", () => {
    expect(smallestAllowedRiskPct(ikram)).toBe(0.5);
    expect(smallestAllowedRiskPct({ maxRiskPct: 1, discretionRiskPct: null, drawdown: null })).toBe(1);
    expect(smallestAllowedRiskPct({ maxRiskPct: null, discretionRiskPct: null, drawdown: null })).toBeNull();
    expect(smallestAllowedRiskPct(null)).toBeNull();
  });
  it("a saved grade's cap only ever lowers it", () => {
    expect(smallestAllowedRiskPct({ maxRiskPct: 1, discretionRiskPct: null, drawdown: null }, 0.4)).toBe(0.4);
    expect(smallestAllowedRiskPct(ikram, 1)).toBe(0.5);
  });
});

describe("likelyMovedStop", () => {
  const usdcad = { direction: "long" as const, entry: 1.43465, stepSize: 0.0001 };

  it("flags the 11 Dec USD/CAD trade: $4.50 risk on about $95,000 (0.005%)", () => {
    const r = likelyMovedStop({ ...usdcad, stop: 1.43463, riskPct: 4.5 / 95_000 * 100, smallestAllowedPct: 0.5 });
    expect(r).toMatchObject({ flag: true, reason: "small-risk", thresholdPct: 0.25 });
  });

  it("never flags an ordinary half-risk trade (risk per trade is a maximum, not a minimum)", () => {
    expect(likelyMovedStop({ ...usdcad, stop: 1.4336, riskPct: 0.5, smallestAllowedPct: 0.5 }).flag).toBe(false);
    expect(likelyMovedStop({ ...usdcad, stop: 1.4336, riskPct: 0.25, smallestAllowedPct: 0.5 }).flag).toBe(false);
    expect(likelyMovedStop({ ...usdcad, stop: 1.4336, riskPct: 0.249, smallestAllowedPct: 0.5 }).flag).toBe(true);
  });

  it("with no risk rule, falls back to under one of the instrument's own steps", () => {
    expect(likelyMovedStop({ ...usdcad, stop: 1.43463, riskPct: 0.005, smallestAllowedPct: null })).toMatchObject({ flag: true, reason: "under-one-step" });
    expect(likelyMovedStop({ ...usdcad, stop: 1.43455, riskPct: null, smallestAllowedPct: null }).flag).toBe(false);
    // An index whose step is 1 point: a 0.5-point stop is flagged, a 3-point stop is not.
    const index = { direction: "short" as const, entry: 21_000, stepSize: 1, riskPct: null, smallestAllowedPct: null };
    expect(likelyMovedStop({ ...index, stop: 21_000.5 }).flag).toBe(true);
    expect(likelyMovedStop({ ...index, stop: 21_003 }).flag).toBe(false);
  });

  it("leaves no stop and an unusable stop to their own questions", () => {
    expect(likelyMovedStop({ ...usdcad, stop: null, riskPct: null, smallestAllowedPct: 0.5 }).flag).toBe(false);
    expect(likelyMovedStop({ ...usdcad, stop: 1.435, riskPct: null, smallestAllowedPct: 0.5 }).flag).toBe(false);
  });
});
