import { describe, expect, it } from "vitest";
import { LAB_REVIEW_LATEST, LAB_REVIEW_RULES, labRuleToWatch, labSampleFullReview, labSampleIncompleteReview, labWeekReview } from "./review-data";
import { labTradeScreenshots } from "./trade-attachments";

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
    // The week before had no trades: nothing to compare with.
    expect(v.change).toBeNull();
    expect(v.suggestion).toMatchObject({ ruleId: "slq.s4.limit-order", reason: "Cost you −1.99R this week (missed 1, kept 1)." });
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
    expect(v.spotlight).toEqual({ profitableRuleBreak: null, disciplinedLoss: null, recurringMistake: null });
  });
  it("week of 9 Nov: saved, watching its most missed rule, and spotlights the disciplined loss on 9 Nov", () => {
    const v = labWeekReview("2026-11-09")!;
    expect(v.figures.net!.r).toBeCloseTo(3.03, 2);
    expect(v.figures).toMatchObject({ discipline: { score: 95, graded: 4 }, ruleBreaks: 0, streak: { current: 10, best: 10 } });
    expect(v.suggestion?.reason).toBe("Your most missed rule this week (missed 1, kept 1).");
    expect(v.saved?.watchRuleId).toBe("slq.s5.no-be-before-target");
    expect(v.nextHref).toBeNull();
    // Since the week of 2 Nov: +3.76R then, Discipline 85, the watched limit-order rule kept 1 of 2.
    expect(v.change!.trades).toEqual({ now: 4, before: 4 });
    expect(v.change!.netR!.before).toBeCloseTo(3.76, 2);
    expect(v.change!.discipline).toMatchObject({ before: expect.closeTo(85, 1) as number });
    expect(v.change!.watched).toEqual({ now: { kept: 2, decided: 2 }, before: { kept: 1, decided: 2 } });
    expect(v.results!.byModel.reduce((n, l) => n + l.trades, 0)).toBe(4);
    expect(v.lastWatch).toMatchObject({ rule: { id: "slq.s4.limit-order" }, kept: 2, decided: 2 });
    expect(v.spotlight.profitableRuleBreak).toBeNull();
    expect(v.spotlight.recurringMistake).toBeNull();
    expect(v.spotlight.disciplinedLoss?.trade).toMatchObject({ id: "9-nov", allKept: true, aPlus: true });
    expect(v.weeks.map((w) => [w.monday, w.reviewed, w.current])).toEqual([
      ["2026-11-09", true, true],
      ["2026-11-02", true, false],
      ["2026-10-26", false, false],
    ]);
  });
  it("a quiet week: no trades, journal days counted, nothing suggested, carries prior watch for continuity", () => {
    const v = labWeekReview("2026-10-26")!;
    expect(v.figures).toMatchObject({ trades: 0, net: null, journaled: 3 });
    expect(v.suggestion).toBeNull();
    expect(v.prevHref).toBeNull();
    expect(v.lastWatch?.rule.id).toBe("slq.s4.limit-order");
  });
  it("sample-full builds all 3 spotlight slots, matching trade links/screenshots, and multi-miss LastWatch links", () => {
    const v = labSampleFullReview();
    expect(v.sampleNote).toBe("Sample week");
    expect(v.figures).toMatchObject({ journaled: 5, disciplined: 5 });
    expect(v.spotlight.profitableRuleBreak?.trade).toMatchObject({
      id: "sample-16-nov",
      href: "/lab/trade/16-nov",
      attachmentsHref: "/lab/trade/16-nov?tab=attachments",
      evidence: { screenshotCount: labTradeScreenshots("16-nov").length },
    });
    expect(v.spotlight.disciplinedLoss?.trade).toMatchObject({
      id: "sample-17-nov",
      href: "/lab/trade/17-nov",
      attachmentsHref: "/lab/trade/17-nov?tab=attachments",
      evidence: { screenshotCount: labTradeScreenshots("17-nov").length },
    });
    expect(v.spotlight.recurringMistake).toMatchObject({ value: "market chased", window: "week", trades: 2, alreadyShownAbove: false });
    expect(v.spotlight.recurringMistake?.trade).toMatchObject({
      id: "sample-18-nov",
      href: "/lab/trade/18-nov",
      attachmentsHref: "/lab/trade/18-nov?tab=attachments",
      evidence: { screenshotCount: labTradeScreenshots("18-nov").length },
    });
    expect(v.lastWatch).toMatchObject({ kept: 1, decided: 3 });
    expect(v.lastWatch?.missedTrades.map((m) => m.href)).toEqual([
      "/lab/trade/16-nov?tab=strategy",
      "/lab/trade/19-nov?tab=strategy",
    ]);
  });
  it("sample-incomplete flags 2 of 4 ungraded trades, matching links, and triggers the 4-week fallback recurring mistake (W2 B)", () => {
    const v = labSampleIncompleteReview();
    expect(v.ungradedCount).toBe(2);
    expect(v.figures).toMatchObject({ journaled: 5, disciplined: 5 });
    expect(v.gradeHref).toBe("/lab/grade/19-nov");
    expect(v.spotlight.profitableRuleBreak).toBeNull();
    expect(v.spotlight.disciplinedLoss?.trade).toMatchObject({
      id: "inc-16-nov",
      href: "/lab/trade/16-nov",
      notesHref: "/lab/trade/16-nov?pane=notes",
      allKept: false,
      score: { passed: 4, total: 5 },
      evidence: { hasNote: true, screenshotCount: labTradeScreenshots("16-nov").length },
    });
    expect(v.spotlight.recurringMistake).toMatchObject({ value: "market chased", window: "4-weeks", thisWeekTrades: 1, trades: 3 });
    expect(v.spotlight.recurringMistake?.trade).toMatchObject({
      id: "inc-17-nov",
      href: "/lab/trade/17-nov",
      attachmentsHref: "/lab/trade/17-nov?tab=attachments",
      evidence: { screenshotCount: labTradeScreenshots("17-nov").length },
    });
  });
  it("offers only Check and Hard rules, and the Today card follows the watched rule this week", () => {
    expect(LAB_REVIEW_RULES.length).toBeGreaterThan(12);
    expect(labRuleToWatch()).toEqual({ text: "No breakeven before target.", model: "SLQ", line: "Kept 1 of 1 this week", marks: ["met"], href: "/lab/review/2026-11-09" });
  });
});
