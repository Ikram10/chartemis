import { describe, expect, it } from "vitest";
import { AUTOMATIC_FAILS, DXY_DIRECTION_CHECK, RATING_SCALE, RUBRIC_CRITERIA, RUBRIC_STARS, automaticFailsFor, isAPlusExecution, validateAutoFail, verdictForStars } from "./rubric";
import { tagsFor } from "./taxonomy";

describe("rubric (audit_rubric.md §1)", () => {
  it("the A+ laurel is 5/5 with no automatic fail and no unresolved data flag (Q17, Q80)", () => {
    expect(isAPlusExecution(5, false, false)).toBe(true);
    expect(isAPlusExecution(5, false, true)).toBe(false);
    expect(isAPlusExecution(5, true, false)).toBe(false);
    expect(isAPlusExecution(4, false, false)).toBe(false);
  });

  it("has the five stars in order with the rubric's names", () => {
    expect(RUBRIC_STARS.map((s) => `${s.star} ${s.numeral} ${s.name}`)).toEqual([
      "1 I Context & Window",
      "2 II Liquidity & DXY",
      "3 III Trigger & Location",
      "4 IV Execution & Risk",
      "5 V Management",
    ]);
  });

  it("rating scale: 5/5 A+ execution, 4/5 acceptable, 3/5 or below rule break", () => {
    expect(verdictForStars(5)).toBe("a-plus-execution");
    expect(verdictForStars(4)).toBe("acceptable");
    for (const passed of [3, 2, 1, 0]) expect(verdictForStars(passed)).toBe("rule-break");
    expect(RATING_SCALE["rule-break"]).toBe("Rule break, review required");
  });

  it("rejects an impossible star count", () => {
    expect(() => verdictForStars(6)).toThrow(RangeError);
    expect(() => verdictForStars(4.5)).toThrow(RangeError);
  });

  it("has the three automatic fails, each tied to an existing Mistakes tag", () => {
    expect(AUTOMATIC_FAILS).toHaveLength(3);
    const mistakes = tagsFor("mistakes").map((t) => t.value);
    for (const fail of AUTOMATIC_FAILS) expect(mistakes).toContain(fail.mistakeTag);
  });
});

describe("per-model criteria (audit_rubric.md §1; checked cell by cell against the doc in apps/web models-data.test.ts)", () => {
  it("has five criteria for each model, SMC 2.0 star V the same as Traditional SMC's", () => {
    for (const model of ["slq", "smc", "smc 2.0"] as const) expect(Object.keys(RUBRIC_CRITERIA[model])).toHaveLength(5);
    expect(RUBRIC_CRITERIA["smc 2.0"][5]).toBe(RUBRIC_CRITERIA.smc[5]);
  });

  it("DXY direction: EUR/USD and USD/CAD sweep opposite DXY extremes", () => {
    expect(DXY_DIRECTION_CHECK.map((c) => `${c.pair} ${c.direction} ${c.dxySweeps}`)).toEqual([
      "EUR/USD long high",
      "EUR/USD short low",
      "USD/CAD long low",
      "USD/CAD short high",
    ]);
  });

  it("rejects a dual sweep flag on Traditional SMC", () => {
    expect(() => validateAutoFail("smc", "dual-sweep")).toThrow(RangeError);
    expect(() => validateAutoFail("slq", "dual-sweep")).not.toThrow();
  });

  it("dual sweep applies to SLQ and SMC 2.0 only", () => {
    expect(automaticFailsFor("smc").map((f) => f.id)).toEqual(["no-dxy-confirmation", "wrong-trigger"]);
    expect(automaticFailsFor("slq").map((f) => f.id)).toContain("dual-sweep");
    expect(automaticFailsFor("smc 2.0").map((f) => f.id)).toContain("dual-sweep");
  });
});
