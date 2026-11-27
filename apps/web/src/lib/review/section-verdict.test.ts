import { isAPlusScore } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { sectionVerdict } from "./section-verdict";

const v = (passed: number, extra: Partial<Parameters<typeof sectionVerdict>[0]> = {}) => sectionVerdict({ passed, total: 5, passMark: 0.8, automaticFail: false, ...extra });

describe("sectionVerdict (the verdict the star rating and the Notebook show)", () => {
  it("against the pass mark of 4 of 5: 5/5 and 4/5 are within the rules, 3/5 is a rule break", () => {
    expect([v(5).verdict, v(4).verdict, v(3).verdict, v(0).verdict]).toEqual(["ok", "ok", "rule-break", "rule-break"]);
  });

  it("Q18: an automatic fail is a rule break whatever the score, and earns no A+", () => {
    expect(v(5, { automaticFail: true })).toEqual({ verdict: "rule-break", aPlus: false });
    expect(v(4, { automaticFail: true }).verdict).toBe("rule-break");
  });

  it("A+ only at 5/5 with nothing unresolved (Q17, Q79, Q80, Q120)", () => {
    expect(v(5).aPlus).toBe(true);
    expect(v(4).aPlus).toBe(false);
    expect(v(5, { unresolvedDataFlag: true })).toEqual({ verdict: "ok", aPlus: false });
    expect(v(5, { overRiskCap: true })).toEqual({ verdict: "rule-break", aPlus: false });
  });

  it("Q101: a discretionary trade is Discretionary, never Rule break, and earns no A+", () => {
    expect(v(2, { discretionary: true })).toEqual({ verdict: "discretionary", aPlus: false });
    expect(v(5, { discretionary: true, automaticFail: true }).verdict).toBe("discretionary");
  });

  it("a model with no pass mark is within the rules unless a hard rule is missed (core meetsPassMark)", () => {
    expect(sectionVerdict({ passed: 1, total: 5, passMark: null, automaticFail: false }).verdict).toBe("ok");
    expect(sectionVerdict({ passed: 5, total: 5, passMark: null, automaticFail: true }).verdict).toBe("rule-break");
  });

  it("isAPlusScore: a hard miss blocks A+ even with every section passed", () => {
    expect(isAPlusScore({ complete: true, passed: 5, total: 5, hardMisses: 1, discretionary: false, overRiskCap: false, unresolvedDataFlag: false })).toBe(false);
    expect(isAPlusScore({ complete: false, passed: 5, total: 5, hardMisses: 0, discretionary: false, overRiskCap: false, unresolvedDataFlag: false })).toBe(false);
  });
});
