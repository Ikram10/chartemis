import { describe, expect, it } from "vitest";
import { gradeMarkLabel, verdictLabel } from "./labels";

describe("grade labels use the saved verdict and score", () => {
  const full = { passed: 5, total: 5 };
  const partial = { passed: 4, total: 5 };

  it("separates full adherence from the A+ award", () => {
    expect(verdictLabel("ok", full)).toBe("All rules kept");
    expect(gradeMarkLabel("A", full)).toBe("All rules kept · 5/5");
    expect(gradeMarkLabel("A+", full)).toBe("All rules kept · 5/5 · A+");
    expect(gradeMarkLabel("A+", partial)).toBe("Passed model · 4/5 · A+");
    expect(gradeMarkLabel("A+")).toBe("A+");
  });

  it("distinguishes a permitted miss and a hard miss at the same score", () => {
    expect(verdictLabel("ok", partial)).toBe("Passed model");
    expect(gradeMarkLabel("B", partial)).toBe("Passed model · 4/5");
    expect(gradeMarkLabel("X", partial)).toBe("Rule break · 4/5");
    expect(gradeMarkLabel("X", full)).toBe("Rule break · 5/5");
  });

  it("never infers a pass from discretionary, incomplete or score-only grades", () => {
    expect(verdictLabel("discretionary", full)).toBe("Discretionary");
    expect(verdictLabel("open", full)).toBe("Not fully graded");
    expect(gradeMarkLabel(null, partial)).toBe("4/5");
    expect(verdictLabel("ok", { passed: 0, total: 0 })).toBe("Passed model");
  });
});
