import { describe, expect, it } from "vitest";
import { signedR } from "@/components/reports/stat-parts";
import { formatPlannedR, formatR } from "./format";

describe("formatR: the one R formatter (premium plan PR 1)", () => {
  it("signs results with + and the typographic minus, two decimals", () => {
    expect(formatR(1.954)).toBe("+1.95R");
    expect(formatR(-1)).toBe("−1.00R");
    expect(formatR(157.06)).toBe("+157.06R");
  });

  it("rounds half away from zero", () => {
    expect(formatR(1.125)).toBe("+1.13R");
    expect(formatR(-1.125)).toBe("−1.13R");
  });

  it("a figure that rounds to zero has no sign, never −0.00R or +0.00R", () => {
    expect(formatR(0)).toBe("0.00R");
    expect(formatR(-0.004)).toBe("0.00R");
    expect(formatR(0.004)).toBe("0.00R");
    expect(formatR(-0)).toBe("0.00R");
  });

  it("the reports' signedR is the same formatter", () => {
    for (const v of [0, -0.004, 0.005, -1.125, 3.14159, -42]) expect(signedR(v)).toBe(formatR(v));
  });
});

describe("formatPlannedR: a plan, never signed", () => {
  it("shows planned R without a plus", () => {
    expect(formatPlannedR(2)).toBe("2.00R");
    expect(formatPlannedR(440.5)).toBe("440.50R");
    expect(formatPlannedR(1.125)).toBe("1.13R");
  });

  it("keeps a minus so a target on the loss side is never hidden", () => {
    expect(formatPlannedR(-0.5)).toBe("−0.50R");
    expect(formatPlannedR(-0.001)).toBe("0.00R");
  });
});
