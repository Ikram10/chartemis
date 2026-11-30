import { describe, expect, it } from "vitest";
import { breakReason } from "./live-5d";

const group = (title: string, graded: boolean, rules: { text: string; kind: string; result: string }[]) => ({ title, graded, rules });

describe("a recap's rule-break reason, from the stored snapshot", () => {
  const passed = [group("I", true, [{ text: "a", kind: "check", result: "met" }])];
  const failedIII = [group("III", true, [{ text: "b", kind: "check", result: "missed" }])];

  it("a missed hard rule comes first", () => {
    const g = [group("II", true, [{ text: "DXY swept", kind: "hard", result: "missed" }])];
    expect(breakReason(g, { riskPct: 2, capPct: 1 })).toBe("Hard rule missed: DXY swept");
  });

  it("a risk above the cap is named with both figures; exactly on the cap is within it (Q120)", () => {
    expect(breakReason(passed, { riskPct: 1.2, capPct: 1 })).toBe("Risk above your cap (1.2% > 1%)");
    expect(breakReason(passed, { riskPct: 1, capPct: 1 })).toBe("Rule break");
  });

  it("a 4/5 at the pass mark over the cap reads the cap only, never a failed section (rules-auditor D1)", () => {
    expect(breakReason(failedIII, { riskPct: 1.5, capPct: 1, score: { passed: 4, total: 5 }, passMark: 0.8 })).toBe("Risk above your cap (1.5% > 1%)");
  });

  it("below the pass mark names the score and the failed sections, beside a risk breach", () => {
    expect(breakReason(failedIII, { riskPct: 1, capPct: 1, score: { passed: 3, total: 5 }, passMark: 0.8 })).toBe("Below the pass mark (3 of 5): III failed");
    expect(breakReason(failedIII, { riskPct: 1.5, capPct: 1, score: { passed: 3, total: 5 }, passMark: 0.8 })).toBe("Risk above your cap (1.5% > 1%) · Below the pass mark (3 of 5): III failed");
  });

  it("no readable snapshot", () => {
    expect(breakReason(undefined, undefined)).toBe("Rule break");
  });
});
