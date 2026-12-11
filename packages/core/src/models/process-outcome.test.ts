import { describe, expect, it } from "vitest";
import { keptRules, processOutcome } from "./process-outcome";

describe("processOutcome (Ikram, 11 Dec 2026)", () => {
  it("kept rules: a win is earned, a loss is a good loss", () => {
    expect(processOutcome(true, "win")).toBe("earned-win");
    expect(processOutcome(true, "loss")).toBe("good-loss");
    expect(processOutcome(true, "breakeven")).toBe("kept-breakeven");
  });
  it("broke rules: a win is lucky, a loss is earned", () => {
    expect(processOutcome(false, "win")).toBe("lucky-win");
    expect(processOutcome(false, "loss")).toBe("earned-loss");
    expect(processOutcome(false, "breakeven")).toBe("broke-breakeven");
  });
  it("no grade class or no result: none", () => {
    expect(processOutcome(null, "win")).toBeNull();
    expect(processOutcome(true, null)).toBeNull();
  });
  it("only a rule break counts as broken", () => {
    expect(keptRules("A+")).toBe(true);
    expect(keptRules("B")).toBe(true);
    expect(keptRules("X")).toBe(false);
    expect(keptRules(null)).toBeNull();
  });
});
