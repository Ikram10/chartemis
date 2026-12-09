import { describe, expect, it } from "vitest";
import type { RepEdgeScanRow } from "@/lib/reports/recaps";
import { isEmptyDraft, latestReviewWeek, mondayOf, parseMonday, reviewProblems, suggestWatchRule, watchLine, watchProgress, weekLabels, weekReview } from "./week";

const row = (id: string, applied: number, missed: number, costR: number | null): RepEdgeScanRow => ({ id, text: id, model: null, applied, missed, costR });
const options = ["a", "b", "c"].map((id) => ({ id, text: `Rule ${id}`, model: "M" }));

describe("weeks", () => {
  it("finds the Monday and the newest week to review", () => {
    expect(mondayOf("2026-11-19")).toBe("2026-11-16");
    expect(mondayOf("2026-11-16")).toBe("2026-11-16");
    expect(mondayOf("2026-11-22")).toBe("2026-11-16");
    // Mon–Thu: last week; from Friday, this week.
    expect(latestReviewWeek("2026-11-19")).toBe("2026-11-09");
    expect(latestReviewWeek("2026-11-20")).toBe("2026-11-16");
    expect(latestReviewWeek("2026-11-22")).toBe("2026-11-16");
    expect(latestReviewWeek("2026-11-23")).toBe("2026-11-16");
  });
  it("accepts only a Monday in a link", () => {
    expect(parseMonday("2026-11-09")).toBe("2026-11-09");
    expect(parseMonday("2026-11-10")).toBeNull();
    expect(parseMonday("2026-02-30")).toBeNull();
    expect(parseMonday("nope")).toBeNull();
  });
  it("labels a week across a month and a year", () => {
    expect(weekLabels("2026-11-09")).toEqual({ label: "Week of 9 Nov", rangeLabel: "9–13 Nov 2026" });
    expect(weekLabels("2026-11-30").rangeLabel).toBe("30 Nov – 4 Dec 2026");
    expect(weekLabels("2029-12-31").rangeLabel).toBe("31 Dec 2029 – 4 Jan 2030");
  });
});

describe("suggestWatchRule", () => {
  it("picks the costliest rule", () => {
    const s = suggestWatchRule([row("a", 4, 1, -0.5), row("b", 4, 2, -1.2), row("c", 4, 3, 0.4)], options);
    expect(s?.ruleId).toBe("b");
    expect(s?.reason).toBe("Cost you −1.20R this week (missed 2 of 4).");
  });
  it("falls back to the most missed rule when nothing cost R", () => {
    const s = suggestWatchRule([row("a", 2, 1, 1.01), row("b", 3, 2, null), row("c", 2, 1, -0.001)], options);
    expect(s?.ruleId).toBe("b");
    expect(s?.reason).toBe("Your most missed rule this week (missed 2 of 3).");
  });
  it("never suggests a rule you can't watch any more, and nothing when nothing was missed", () => {
    expect(suggestWatchRule([row("gone", 4, 2, -2), row("a", 4, 1, -0.2)], options)?.ruleId).toBe("a");
    expect(suggestWatchRule([], options)).toBeNull();
  });
});

describe("watchProgress", () => {
  const snap = (result: "met" | "missed" | "na", discretionary = false) => ({
    snapshot: { discretionary, r: 1, gradedAt: "2026-11-16T10:00:00Z", model: { id: "m" }, groups: [{ id: "g", graded: true, rules: [{ id: "a", result }] }] },
  });
  it("counts kept of decided, discretionary left out", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p = watchProgress("a", [snap("met"), snap("missed"), snap("na"), snap("met", true)] as any);
    expect(p).toEqual({ kept: 1, decided: 2 });
    expect(watchLine(p)).toBe("Kept 1 of 2 this week");
    expect(watchLine({ kept: 0, decided: 0 })).toBe("Not graded yet this week");
  });
});

describe("reviewProblems", () => {
  const ids = new Set(["a"]);
  it("keeps each line to one line and 280 characters, and the rule to an active one", () => {
    expect(reviewProblems({ keep: "ok", stop: "x\ny", try: "z".repeat(281), watchRuleId: "gone" }, ids)).toEqual({
      stop: "Stop is one line.",
      try: "Try is at most 280 characters.",
      watch: "Pick one of your active rules.",
    });
    expect(reviewProblems({ keep: "z".repeat(280), stop: "", try: "", watchRuleId: "a" }, ids)).toEqual({});
  });
  it("knows an empty draft", () => {
    expect(isEmptyDraft({ keep: " ", stop: "", try: "", watchRuleId: null })).toBe(true);
    expect(isEmptyDraft({ keep: "", stop: "", try: "", watchRuleId: "a" })).toBe(false);
  });
});

describe("weekReview on a quiet week", () => {
  it("shows the journal days and links only to weeks that exist", () => {
    const day = (date: string, journaled: boolean) => ({ date, weekday: true, journaled, traded: false, isToday: false, score: { perfect: journaled ? true : null } });
    const v = weekReview({
      monday: "2026-11-09",
      recap: null,
      recapHref: null,
      days: [day("2026-11-09", true), day("2026-11-10", false), day("2026-11-11", true)],
      rules: options,
      saved: null,
      latest: "2026-11-09",
      earliest: "2026-11-11",
      hrefOf: (m) => `/review/${m}`,
      trades: [],
      graded: [],
      previousWatch: null,
      reviewed: new Set(),
    });
    expect(v.days.map((d) => [d.weekday, d.r, d.journaled])).toEqual([
      ["Mon", null, true],
      ["Tue", null, false],
      ["Wed", null, true],
      ["Thu", null, false],
      ["Fri", null, false],
    ]);
    expect(v.curve).toEqual([]);
    expect(v.lastWatch).toBeNull();
    // The picker stops at the earliest week: just this one.
    expect(v.weeks.map((w) => [w.monday, w.current, w.reviewed])).toEqual([["2026-11-09", true, false]]);
    expect(v.figures).toMatchObject({ trades: 0, net: null, journaled: 2, disciplined: 2, streak: { current: 2, best: 2 } });
    // An unjournaled no-trade day is skipped, never a break.
    expect(v.prevHref).toBeNull();
    expect(v.nextHref).toBeNull();
    expect(v.suggestion).toBeNull();
    expect(v.fixFirst).toBeNull();
  });
});
