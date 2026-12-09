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
    expect(v.saved?.watchRuleId).toBe("slq.s4.limit-order");
    expect(labWeekReview("2026-11-02", true)!.saved).toBeNull();
    expect(v.missedRules.map((r) => [r.id, r.marks])).toEqual([["slq.s4.limit-order", ["met", "missed"]]]);
    expect(v.days.map((d) => [d.weekday, d.trades, d.result])).toEqual([
      ["Mon", 1, "win"],
      ["Tue", 1, "loss"],
      ["Wed", 0, null],
      ["Thu", 1, "win"],
      ["Fri", 1, "breakeven"],
    ]);
    expect(v.curve.map((p) => p.label)).toEqual(["#1 Mon", "#2 Tue", "#3 Thu", "#4 Fri"]);
    expect(v.curve.at(-1)!.cumulative).toBeCloseTo(v.figures.net!.r!, 6);
    expect(v.recapHref).toBe("/lab/reports/recaps/weekly-2026-11-02");
  });
  it("week of 9 Nov: saved, watching its most missed rule (missing it didn't cost R)", () => {
    const v = labWeekReview("2026-11-09")!;
    expect(v.figures.net!.r).toBeCloseTo(3.03, 2);
    expect(v.figures).toMatchObject({ discipline: { score: 95, graded: 4 }, ruleBreaks: 0, streak: { current: 10, best: 10 } });
    expect(v.suggestion?.reason).toBe("Your most missed rule this week (missed 1 of 2).");
    expect(v.saved?.watchRuleId).toBe("slq.s5.no-be-before-target");
    expect(v.nextHref).toBeNull();
    expect(v.lastWatch).toMatchObject({ rule: { id: "slq.s4.limit-order" }, kept: 2, decided: 2 });
    expect(v.weeks.map((w) => [w.monday, w.reviewed, w.current])).toEqual([
      ["2026-11-09", true, true],
      ["2026-11-02", true, false],
      ["2026-10-26", false, false],
    ]);
  });
  it("a quiet week: no trades, journal days counted, nothing suggested", () => {
    const v = labWeekReview("2026-10-26")!;
    expect(v.figures).toMatchObject({ trades: 0, net: null, journaled: 3 });
    expect(v.suggestion).toBeNull();
    expect(v.prevHref).toBeNull();
  });
  it("offers only Check and Hard rules, and the Today card follows the watched rule this week", () => {
    expect(LAB_REVIEW_RULES.length).toBeGreaterThan(0);
    expect(labRuleToWatch()).toEqual({ text: "No breakeven before target.", model: "SLQ", line: "Kept 1 of 1 this week", marks: ["met"], href: "/lab/review/2026-11-09" });
  });
});
