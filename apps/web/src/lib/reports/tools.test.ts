import { describe, expect, it } from "vitest";
import { customCondition, whatIfControls } from "./tools";

describe("tool controls from the URL", () => {
  it("What-If: a target is a plain number from 0.1 to 100; a cut-off is HH:MM", () => {
    for (const bad of ["abc", "1e3", "0", "101", "-2", ""]) expect(whatIfControls(new URLSearchParams(`target=${bad}`)).targetR).toBeNull();
    expect(whatIfControls(new URLSearchParams("target=2.5")).targetR).toBe(2.5);
    expect(whatIfControls(new URLSearchParams("cutoff=25:00")).cutoff).toBeNull();
    expect(whatIfControls(new URLSearchParams("cutoff=13:00")).cutoff).toBe("13:00");
    expect(whatIfControls(new URLSearchParams("disc_skip=yes")).skipDiscretionary).toBe(true);
  });

  it("Custom stats: an unknown condition falls back to the first; N is clamped to its range", () => {
    expect(customCondition(new URLSearchParams("cond=x"))).toEqual({ kind: "after-losses", n: 2 });
    expect(customCondition(new URLSearchParams("cond=after-losses&n=999"))).toEqual({ kind: "after-losses", n: 2 });
    expect(customCondition(new URLSearchParams("cond=nth-of-day&n=3"))).toEqual({ kind: "nth-of-day", n: 3 });
    expect(customCondition(new URLSearchParams("cond=after-rule-break&n=5"))).toEqual({ kind: "after-rule-break" });
  });
});
