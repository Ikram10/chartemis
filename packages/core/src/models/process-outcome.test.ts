import { describe, expect, it } from "vitest";
import { keptRules, processOutcome, PROCESS_OUTCOME_LABELS, PROCESS_OUTCOME_ORDER } from "./process-outcome";

describe("processOutcome (Ikram, 11 Dec 2026)", () => {
  it("retains the saved filter keys and labels full and partial passes together", () => {
    expect(PROCESS_OUTCOME_ORDER.map((key) => [key, PROCESS_OUTCOME_LABELS[key].label])).toEqual([
      ["earned-win", "Passed model · won"],
      ["good-loss", "Passed model · lost"],
      ["lucky-win", "Rule break · won"],
      ["earned-loss", "Rule break · lost"],
      ["kept-breakeven", "Passed model · breakeven"],
      ["broke-breakeven", "Rule break · breakeven"],
    ]);
  });
  it("keeps the original model-pass outcomes", () => {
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
