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
  });
});
