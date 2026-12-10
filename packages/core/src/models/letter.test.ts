import { describe, expect, it } from "vitest";
import { letterGrade, type LetterInput } from "./letter";

const base: LetterInput = { verdict: "ok", aPlus: false, passed: 5, total: 5, passMark: 0.8, hardMiss: false, overRiskCap: false };

describe("letterGrade", () => {
  it("A+ is the saved A+", () => expect(letterGrade({ ...base, aPlus: true })).toBe("A+"));
  it("5/5 without A+ is A", () => expect(letterGrade(base)).toBe("A"));
  it("4/5 within the rules is B", () => expect(letterGrade({ ...base, passed: 4 })).toBe("B"));
  it("a rule break is ✕ whatever the score", () => {
    expect(letterGrade({ ...base, verdict: "rule-break" })).toBe("X");
    expect(letterGrade({ ...base, verdict: "rule-break", passed: 3 })).toBe("X");
  });
  it("a rules-basis model with no pass mark: 100% A, less B", () => {
    expect(letterGrade({ ...base, passed: 7, total: 7, passMark: null })).toBe("A");
    expect(letterGrade({ ...base, passed: 2, total: 7, passMark: null })).toBe("B");
  });
  describe("discretionary", () => {
    const d: LetterInput = { ...base, verdict: "discretionary" };
    it("never A+", () => expect(letterGrade({ ...d, aPlus: true })).toBe("A"));
    it("4/5 is B", () => expect(letterGrade({ ...d, passed: 4 })).toBe("B"));
    it("below the pass mark, a hard miss or over the cap is ✕", () => {
      expect(letterGrade({ ...d, passed: 3 })).toBe("X");
      expect(letterGrade({ ...d, hardMiss: true })).toBe("X");
      expect(letterGrade({ ...d, overRiskCap: true })).toBe("X");
    });
  });
  it("a grade with nothing applicable is B: no evidence of a clean trade", () => {
    expect(letterGrade({ ...base, passed: 0, total: 0 })).toBe("B");
  });
});
