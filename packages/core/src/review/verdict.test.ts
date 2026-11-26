import { describe, expect, it } from "vitest";
import { reviewVerdict } from "./verdict";

describe("reviewVerdict (Q18)", () => {
  it("any automatic fail is a rule break, whatever the stars", () => {
    expect(reviewVerdict(4, ["no-dxy-confirmation"])).toBe("rule-break");
    expect(reviewVerdict(5, ["wrong-trigger"])).toBe("rule-break");
    expect(reviewVerdict(5, ["dual-sweep", "wrong-trigger"])).toBe("rule-break");
  });

  it("with no automatic fail it follows the rating scale", () => {
    expect(reviewVerdict(5, [])).toBe("a-plus-execution");
    expect(reviewVerdict(4, [])).toBe("acceptable");
    expect(reviewVerdict(3, [])).toBe("rule-break");
  });

  it("takes the fails or just whether there are any", () => {
    expect(reviewVerdict(5, true)).toBe("rule-break");
    expect(reviewVerdict(4, false)).toBe("acceptable");
  });

  it("still rejects an impossible star count", () => {
    expect(() => reviewVerdict(6, ["wrong-trigger"])).toThrow(RangeError);
  });
});
