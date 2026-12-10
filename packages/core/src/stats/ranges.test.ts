import { describe, expect, it } from "vitest";
import { meanRange, meanDiffRange, t95, wilsonRange } from "./ranges";

const r3 = (x: number) => Math.round(x * 1000) / 1000;

describe("likely ranges (V1.2 P2)", () => {
  it("Wilson: 5 wins of 12 (the March backtest), by hand 0.193–0.680", () => {
    const w = wilsonRange(5, 12)!;
    expect([r3(w.lo), r3(w.hi)]).toEqual([0.193, 0.68]);
  });
  it("Wilson stays inside 0–1 at no wins and all wins", () => {
    expect(wilsonRange(0, 10)!.lo).toBe(0);
    expect(r3(wilsonRange(0, 10)!.hi)).toBe(0.278);
    expect(wilsonRange(10, 10)!.hi).toBe(1);
    expect(r3(wilsonRange(10, 10)!.lo)).toBe(0.722);
  });
  it("Wilson refuses nonsense", () => {
    expect(wilsonRange(1, 0)).toBeNull();
    expect(wilsonRange(3, 2)).toBeNull();
    expect(wilsonRange(1.5, 4)).toBeNull();
  });
  it("mean range: 1, 2, 3, 4 → 2.5 ± t(3) 3.182 × 1.291 ÷ 2; with z 1.96 given, ± 1.265", () => {
    const m = meanRange([1, 2, 3, 4])!;
    expect([r3(m.lo), r3(m.hi)]).toEqual([0.446, 4.554]);
    const z = meanRange([1, 2, 3, 4], 1.96)!;
    expect([r3(z.lo), r3(z.hi)]).toEqual([1.235, 3.765]);
  });
  it("t at n − 1 degrees of freedom up to 30 values, then 1.96", () => {
    expect([t95(2), t95(10), t95(12), t95(30)]).toEqual([12.706, 2.262, 2.201, 2.045]);
    expect([t95(31), t95(500)].map((x) => Math.round(x * 100) / 100)).toEqual([1.96, 1.96]);
  });
  it("mean range needs two finite values; equal values give a zero-width range", () => {
    expect(meanRange([1])).toBeNull();
    expect(meanRange([1, Number.NaN])).toBeNull();
    expect(meanRange([0.5, 0.5, 0.5])).toEqual({ lo: 0.5, hi: 0.5 });
  });
  it("difference range: [1,2,3,4] − [0,0,1,1] → 2 ± t(3) 3.182 × √(1.667/4 + 0.333/4)", () => {
    const d = meanDiffRange([1, 2, 3, 4], [0, 0, 1, 1])!;
    expect([r3(d.lo), r3(d.hi)]).toEqual([-0.25, 4.25]);
  });
  it("difference range uses the smaller side's t, and needs two finite values a side", () => {
    // 2 values against 40: t(1) 12.706, not 1.96.
    const wide = meanDiffRange([0, 2], Array.from({ length: 40 }, (_, i) => (i % 2 ? 1 : 0)))!;
    expect(r3(wide.hi - wide.lo) / 2).toBeCloseTo(12.706 * Math.sqrt(2 / 2 + (40 / 39) * 0.25 / 40), 2);
    expect(meanDiffRange([1], [1, 2])).toBeNull();
    expect(meanDiffRange([1, 2], [1, Number.POSITIVE_INFINITY])).toBeNull();
  });
});
