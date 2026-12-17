import { describe, expect, it } from "vitest";
import { niceAxis, rAxis } from "./chart-theme";

describe("rAxis", () => {
  it("uses 2R steps once the range is wider than 4R, so every grid step is the same size", () => {
    expect(rAxis([-1.06, 4.18])).toEqual({ domain: [-2, 6], ticks: [-2, 0, 2, 4, 6] });
  });

  it("uses 1R steps for a narrow range and always includes zero", () => {
    expect(rAxis([-1.15])).toEqual({ domain: [-2, 0], ticks: [-2, -1, 0] });
    expect(rAxis([0.4, 1.95])).toEqual({ domain: [0, 2], ticks: [0, 1, 2] });
  });

  it("niceAxis steps in 1, 2 or 5 × 10ⁿ for dollars, percent and pips", () => {
    expect(niceAxis([-1062.5, 4177.22])).toEqual({ domain: [-2000, 6000], ticks: [-2000, 0, 2000, 4000, 6000] });
    expect(niceAxis([-10, 48])).toEqual({ domain: [-20, 60], ticks: [-20, 0, 20, 40, 60] });
    expect(niceAxis([99_867.61, 110_554.45], { includeZero: false })).toEqual({
      domain: [95_000, 115_000],
      ticks: [95_000, 100_000, 105_000, 110_000, 115_000],
    });
  });

  it("handles an empty or all-zero series", () => {
    expect(rAxis([])).toEqual({ domain: [0, 0], ticks: [0] });
    expect(rAxis([0, 0])).toEqual({ domain: [0, 0], ticks: [0] });
  });

  it("keeps a wide R range to a handful of gridlines (L4: live 0–160R drew about 80 labels)", () => {
    expect(rAxis([0, 157.06])).toEqual({ domain: [0, 200], ticks: [0, 50, 100, 150, 200] });
    expect(rAxis([-3.2, 135.23])).toEqual({ domain: [-50, 150], ticks: [-50, 0, 50, 100, 150] });
    expect(rAxis([-12, 18]).ticks).toEqual([-20, -10, 0, 10, 20]);
    for (const hi of [5, 9.9, 13, 27, 61, 140, 480, 1234]) {
      const { ticks } = rAxis([-0.4, hi]);
      expect(ticks.length, `0–${hi}R`).toBeLessThanOrEqual(7);
      expect(ticks).toContain(0);
      expect(ticks.every((t) => Number.isInteger(t)), `whole R at ${hi}`).toBe(true);
    }
  });

  it("keeps 2R steps up to a 10R range, so the fixture month's axes don't move", () => {
    expect(rAxis([-2.1, 7.9]).ticks).toEqual([-4, -2, 0, 2, 4, 6, 8]);
  });
});
