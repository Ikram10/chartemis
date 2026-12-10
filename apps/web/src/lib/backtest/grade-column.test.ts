import { describe, expect, it } from "vitest";
import type { GradeSnapshot } from "@chartemis/core";
import { exitText, gradeText } from "./grade-column";

const snap = (verdict: GradeSnapshot["verdict"], discretionary = false, passed = 4, hardMiss = false) =>
  ({
    verdict,
    discretionary,
    score: { basis: "sections", passed, total: 5 },
    model: { passMark: 0.8 },
    groups: [{ rules: [{ kind: "hard", result: hardMiss ? "missed" : "met" }] }],
    riskPct: 1,
    riskCapPct: 1,
  }) as unknown as GradeSnapshot;

describe("the session list's Grade column shows the saved verdict (audit, 7 Dec 2026)", () => {
  it("ungraded", () => expect(gradeText({ snapshot: null } as never)).toMatchObject({ text: "To grade", toGrade: true }));
  it("within the rules", () => expect(gradeText({ snapshot: snap("ok") } as never).text).toBe("4 of 5 sections · Within the rules"));
  it("rule break", () => expect(gradeText({ snapshot: snap("rule-break") } as never)).toMatchObject({ text: "4 of 5 sections · Rule break", tone: "text-crimson" }));
  it("not fully graded", () => expect(gradeText({ snapshot: snap("open") } as never).text).toBe("4 of 5 sections · Not fully graded"));
  it("A+ (the review's saved flag)", () => expect(gradeText({ snapshot: snap("ok"), aPlus: true } as never)).toMatchObject({ text: "4 of 5 sections · Within the rules · A+", short: "A+", mark: "a-plus" }));
  it("A+ is only read on a trade within the rules", () => expect(gradeText({ snapshot: snap("rule-break"), aPlus: true } as never).mark).toBe("rule-break"));
  it("compact marks", () => {
    expect(gradeText({ snapshot: snap("ok") } as never)).toMatchObject({ short: "Within", mark: "within" });
    expect(gradeText({ snapshot: snap("rule-break") } as never)).toMatchObject({ short: "Rule break", mark: "rule-break" });
  });
  it("letters (Ikram, 10 Dec 2026)", () => {
    expect(gradeText({ snapshot: snap("ok", false, 5), aPlus: true } as never).letter).toBe("A+");
    expect(gradeText({ snapshot: snap("ok", false, 5) } as never).letter).toBe("A");
    expect(gradeText({ snapshot: snap("ok") } as never).letter).toBe("B");
    expect(gradeText({ snapshot: snap("rule-break", false, 5, true) } as never).letter).toBe("X");
    expect(gradeText({ snapshot: snap("open") } as never).letter).toBeUndefined();
    expect(gradeText({ snapshot: snap("discretionary", true, 4, true) } as never)).toMatchObject({ letter: null, discretionary: true });
  });
  it("discretionary", () => expect(gradeText({ snapshot: snap("discretionary", true) } as never).text).toBe("Discretionary"));
});

describe("the Exit column", () => {
  it("names a typed exit", () => expect(exitText({ exitReason: "manual" })).toBe("typed"));
  it("names T / L / E exits", () => expect(exitText({ exitReason: "target" })).toBe("at target"));
  it("— when not recorded (imports, older trades)", () => {
    expect(exitText({ exitReason: null })).toBe("not recorded");
    expect(exitText({})).toBe("not recorded");
  });
});
