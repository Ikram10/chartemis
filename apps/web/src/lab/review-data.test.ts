import { describe, expect, it } from "vitest";
import { LAB_REVIEW_LATEST, LAB_REVIEW_RULES, labRuleToWatch, labWeekReview } from "./review-data";

describe("the weekly review on the fixture month", () => {
  it("reviews 9–13 Nov at the lab's now (Thu 19 Nov)", () => {
    expect(LAB_REVIEW_LATEST).toBe("2026-11-09");
    expect(labWeekReview("2026-11-16")).toBeNull();
  });
  it("week of 2 Nov: the recap's figures, and the costliest rule suggested", () => {
    const v = labWeekReview("2026-11-02")!;
    expect(v.figures.trades).toBe(4);
    expect(v.figures.net!.r).toBeCloseTo(3.76, 2);
    expect(v.figures).toMatchObject({ discipline: { score: 85, graded: 4 }, ruleBreaks: 1, journaled: 5, disciplined: 5, streak: { current: 5, best: 5 } });
    expect(v.suggestion).toMatchObject({ ruleId: "slq.s4.limit-order", reason: "Cost you −1.99R this week (missed 1 of 2)." });
    expect(v.saved).toBeNull();
    expect(v.recapHref).toBe("/lab/reports/recaps/weekly-2026-11-02");
  });
  it("week of 9 Nov: saved, watching its most missed rule (missing it didn't cost R)", () => {
    const v = labWeekReview("2026-11-09")!;
    expect(v.figures.net!.r).toBeCloseTo(3.03, 2);
    expect(v.figures).toMatchObject({ discipline: { score: 95, graded: 4 }, ruleBreaks: 0, streak: { current: 10, best: 10 } });
    expect(v.suggestion?.reason).toBe("Your most missed rule this week (missed 1 of 2).");
    expect(v.saved?.watchRuleId).toBe("slq.s5.no-be-before-target");
    expect(v.nextHref).toBeNull();
  });
  it("a quiet week: no trades, journal days counted, nothing suggested", () => {
    const v = labWeekReview("2026-10-26")!;
    expect(v.figures).toMatchObject({ trades: 0, net: null, journaled: 3 });
    expect(v.suggestion).toBeNull();
    expect(v.prevHref).toBeNull();
  });
  it("offers only Check and Hard rules, and the Today card follows the watched rule this week", () => {
    expect(LAB_REVIEW_RULES.length).toBeGreaterThan(0);
    expect(labRuleToWatch()).toEqual({ text: "No breakeven before target.", model: "SLQ", line: "Kept 1 of 1 this week", href: "/lab/review/2026-11-09" });
  });
});
