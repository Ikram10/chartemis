import { describe, expect, it } from "vitest";
import { AUTOMATIC_FAILS, RATING_SCALE, RUBRIC_STARS, verdictForStars } from "./rubric";
import { tagsFor } from "./taxonomy";

describe("rubric (audit_rubric.md §1)", () => {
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

  it("an automatic fail is a rule break at any star count (fixtures.md, 16 Nov)", () => {
    expect(verdictForStars(4, true)).toBe("rule-break");
    expect(verdictForStars(5, true)).toBe("rule-break");
    expect(verdictForStars(4, false)).toBe("acceptable");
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
