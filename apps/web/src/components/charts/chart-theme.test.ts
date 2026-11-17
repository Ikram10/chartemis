import { describe, expect, it } from "vitest";
import { rAxis } from "./chart-theme";

describe("rAxis", () => {
  it("uses 2R steps once the range is wider than 4R, so every grid step is the same size", () => {
    expect(rAxis([-1.06, 4.18])).toEqual({ domain: [-2, 6], ticks: [-2, 0, 2, 4, 6] });
  });

  it("uses 1R steps for a narrow range and always includes zero", () => {
    expect(rAxis([-1.15])).toEqual({ domain: [-2, 0], ticks: [-2, -1, 0] });
    expect(rAxis([0.4, 1.95])).toEqual({ domain: [0, 2], ticks: [0, 1, 2] });
  });

  it("handles an empty or all-zero series", () => {
    expect(rAxis([])).toEqual({ domain: [0, 0], ticks: [0] });
  });
});
