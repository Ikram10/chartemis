import { activeRules, modelTemplate, snapshotOf, type RuleResults } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import type { RepEdgeScanRow } from "@/lib/reports/recaps";
import {
  isEmptyDraft,
  latestReviewWeek,
  mondayOf,
  parseMonday,
  pickWeeklyExamples,
  reviewProblems,
  suggestWatchRule,
  watchLine,
  watchProgress,
  weekLabels,
  weekReview,
  type ReviewSpotlightTradeInput,
} from "./week";

const row = (id: string, applied: number, missed: number, costR: number | null): RepEdgeScanRow => ({ id, text: id, model: null, applied, missed, costR });
const options = ["a", "b", "c"].map((id) => ({ id, text: `Rule ${id}`, model: "M" }));

function makeSnap(opts: { missed?: readonly string[]; r: number | null; discretionary?: boolean; gradedAt?: string } = { r: 1 }) {
  const model = modelTemplate("slq");
  const results: Record<string, "met" | "missed" | "na"> = {};
  for (const { rule } of activeRules(model)) {
    if (rule.kind !== "info") results[rule.id] = "met";
  }
  results["slq.s2.v2-m5-manipulation"] = "na";
  results["slq.s5.ny-fixed-2r"] = "na";
  for (const id of opts.missed ?? []) {
    if (id in results) results[id] = "missed";
  }
  const r = opts.r;
  return snapshotOf({
    model,
    results: results as RuleResults,
    reasons: {},
    outcome: r === null ? "breakeven" : Math.abs(r) <= 0.1 ? "breakeven" : r > 0 ? "winner" : "loser",
    discretionary: opts.discretionary ?? false,
    gradedAt: opts.gradedAt ?? "2026-11-16T10:00:00Z",
    riskCapPct: 1,
    riskPct: 1,
    r,
    tagValue: (id) => id,
  });
}

function makeTrade(overrides: Partial<ReviewSpotlightTradeInput> & { id: string; day: string; r: number | null }): ReviewSpotlightTradeInput {
  return {
    closedAt: `${overrides.day}T10:00:00Z`,
    title: `${overrides.id} · EUR/USD short · SLQ`,
    href: `/trades/${overrides.id}`,
    snapshot: makeSnap({ r: overrides.r }),
    mistakeTags: [],
    ...overrides,
  };
}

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
  it("picks the costliest rule with both missed and kept counts (C01)", () => {
    const s = suggestWatchRule([row("a", 4, 1, -0.5), row("b", 4, 2, -1.2), row("c", 4, 3, 0.4)], options);
    expect(s?.ruleId).toBe("b");
    expect(s?.reason).toBe("Cost you −1.20R this week (missed 2, kept 2).");
  });
  it("falls back to the most missed rule when nothing cost R", () => {
    const s = suggestWatchRule([row("a", 2, 1, 1.01), row("b", 3, 2, null), row("c", 2, 1, -0.001)], options);
    expect(s?.ruleId).toBe("b");
    expect(s?.reason).toBe("Your most missed rule this week (missed 2, kept 1).");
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

describe("pickWeeklyExamples", () => {
  it("selects all 3 spotlight slots deterministically and skips duplicates", () => {
    const trades: ReviewSpotlightTradeInput[] = [
      // Two profitable rule breaks: t-lucky-big (+2.1R) beats t-lucky-small (+1.2R).
      makeTrade({ id: "t-lucky-small", day: "2026-11-16", closedAt: "2026-11-16T11:00:00Z", r: 1.2, snapshot: makeSnap({ missed: ["slq.s2.dxy-confirmed"], r: 1.2 }) }),
      makeTrade({ id: "t-lucky-big", day: "2026-11-16", closedAt: "2026-11-16T09:00:00Z", r: 2.1, snapshot: makeSnap({ missed: ["slq.s2.dxy-confirmed"], r: 2.1 }) }),
      // Two disciplined losses: allKept (-1.0R) beats 4/5 Passed model (-1.5R) per C03.
      makeTrade({ id: "t-loss-4of5", day: "2026-11-17", closedAt: "2026-11-17T10:00:00Z", r: -1.5, snapshot: makeSnap({ missed: ["slq.s5.no-early-exit"], r: -1.5 }) }),
      makeTrade({ id: "t-loss-allkept", day: "2026-11-17", closedAt: "2026-11-17T08:30:00Z", r: -1.0, snapshot: makeSnap({ r: -1.0 }) }),
      // Two in-week recurring mistake trades ("market chased") + 1 clean winner.
      makeTrade({ id: "t-chased-1", day: "2026-11-18", closedAt: "2026-11-18T12:00:00Z", r: -1.06, snapshot: makeSnap({ missed: ["slq.s4.limit-order", "slq.s5.no-early-exit"], r: -1.06 }), mistakeTags: ["market chased"] }),
      makeTrade({ id: "t-chased-2", day: "2026-11-19", closedAt: "2026-11-19T12:00:00Z", r: -1.05, snapshot: makeSnap({ missed: ["slq.s4.limit-order", "slq.s5.no-early-exit"], r: -1.05 }), mistakeTags: ["market chased"] }),
      makeTrade({ id: "t-clean-win", day: "2026-11-20", closedAt: "2026-11-20T10:00:00Z", r: 3.0, snapshot: makeSnap({ r: 3.0 }) }),
    ];

    const s = pickWeeklyExamples(trades, { monday: "2026-11-16" });
    expect(s.profitableRuleBreak?.trade.id).toBe("t-lucky-big");
    expect(s.profitableRuleBreak?.count).toBe(2);
    expect(s.disciplinedLoss?.trade.id).toBe("t-loss-allkept");
    expect(s.disciplinedLoss?.trade.allKept).toBe(true);
    expect(s.disciplinedLoss?.count).toBe(2);
    expect(s.recurringMistake).toMatchObject({
      value: "market chased",
      window: "week",
      windowFrom: "2026-11-16",
      windowTo: "2026-11-20",
      thisWeekTrades: 2,
      trades: 2,
      withR: 2,
      alreadyShownAbove: false,
    });
    // Clean trades this week: t-loss-4of5 (-1.5), t-loss-allkept (-1.0), t-clean-win (+3.0) => mean +0.5/3 = +0.16666...
    expect(s.recurringMistake!.cleanTrades).toBe(3);
    expect(s.recurringMistake!.netR).toBeCloseTo(-2.11, 6);
    expect(s.recurringMistake!.costR).toBeCloseTo(-2.11 - 2 * (0.5 / 3), 6);
    // Representative trade: lowest net R in-week (-1.06 beats -1.05).
    expect(s.recurringMistake!.trade.id).toBe("t-chased-1");
  });

  it("falls back to trailing 4 Mon–Fri weeks (W2 B) only when the tag occurred this week", () => {
    const trades: ReviewSpotlightTradeInput[] = [
      // Prior-only tag (>= 2 in prior weeks, 0 this week) must NOT qualify.
      makeTrade({ id: "p-old-1", day: "2026-11-03", r: -1.0, snapshot: makeSnap({ missed: ["slq.s4.limit-order", "slq.s5.no-early-exit"], r: -1.0 }), mistakeTags: ["early exit"] }),
      makeTrade({ id: "p-old-2", day: "2026-11-10", r: -1.0, snapshot: makeSnap({ missed: ["slq.s4.limit-order", "slq.s5.no-early-exit"], r: -1.0 }), mistakeTags: ["early exit"] }),
      // Too old (before monday - 21d = 2026-10-26) must NOT count.
      makeTrade({ id: "too-old", day: "2026-10-23", r: -1.0, snapshot: makeSnap({ missed: ["slq.s4.limit-order", "slq.s5.no-early-exit"], r: -1.0 }), mistakeTags: ["market chased"] }),
      // Weekend trade inside date range must NOT count in Mon–Fri window.
      makeTrade({ id: "weekend", day: "2026-11-07", r: -1.0, snapshot: makeSnap({ missed: ["slq.s4.limit-order", "slq.s5.no-early-exit"], r: -1.0 }), mistakeTags: ["market chased"] }),
      // Two valid trailing Mon–Fri trades + 1 this week => 3rd time in 4 weeks!
      makeTrade({ id: "prior-1", day: "2026-10-28", r: -1.0, snapshot: makeSnap({ missed: ["slq.s4.limit-order", "slq.s5.no-early-exit"], r: -1.0 }), mistakeTags: ["market chased"] }),
      makeTrade({ id: "prior-2", day: "2026-11-04", r: -1.05, snapshot: makeSnap({ missed: ["slq.s4.limit-order", "slq.s5.no-early-exit"], r: -1.05 }), mistakeTags: ["market chased"] }),
      makeTrade({ id: "week-1", day: "2026-11-17", r: -1.06, snapshot: makeSnap({ missed: ["slq.s4.limit-order", "slq.s5.no-early-exit"], r: -1.06 }), mistakeTags: ["market chased"] }),
      // Clean baseline in the 4-week window.
      makeTrade({ id: "clean-1", day: "2026-11-05", r: 2.0, snapshot: makeSnap({ r: 2.0 }) }),
    ];

    const s = pickWeeklyExamples(trades, { monday: "2026-11-16" });
    expect(s.profitableRuleBreak).toBeNull();
    expect(s.disciplinedLoss).toBeNull();
    expect(s.recurringMistake).toMatchObject({
      value: "market chased",
      window: "4-weeks",
      windowFrom: "2026-10-26",
      windowTo: "2026-11-20",
      thisWeekTrades: 1,
      trades: 3,
      withR: 3,
      cleanTrades: 1,
      cleanAvgR: 2.0,
      alreadyShownAbove: false,
    });
    expect(s.recurringMistake!.netR).toBeCloseTo(-3.11, 6);
    expect(s.recurringMistake!.costR).toBeCloseTo(-3.11 - 3 * 2.0, 6);
    expect(s.recurringMistake!.trade.id).toBe("week-1");
  });

  it("excludes discretionary, ungraded, and missing-R trades from win/loss slots, and never fabricates 0R for missing-R mistakes", () => {
    const trades: ReviewSpotlightTradeInput[] = [
      // Discretionary lucky win & disciplined loss -> excluded (Q140).
      makeTrade({ id: "disc-win", day: "2026-11-16", r: 2.5, snapshot: makeSnap({ missed: ["slq.s2.dxy-confirmed"], r: 2.5, discretionary: true }) }),
      makeTrade({ id: "disc-loss", day: "2026-11-16", r: -1.0, snapshot: makeSnap({ r: -1.0, discretionary: true }) }),
      // Ungraded -> excluded.
      makeTrade({ id: "ungraded", day: "2026-11-17", r: -1.0, snapshot: null }),
      // Missing R graded trades carrying a recurring mistake -> counted in occurrences, null R/cost (never 0R).
      makeTrade({ id: "no-r-1", day: "2026-11-18", r: null, snapshot: makeSnap({ missed: ["slq.s2.dxy-confirmed"], r: null }), mistakeTags: ["no dxy confirmation"] }),
      makeTrade({ id: "no-r-2", day: "2026-11-19", r: null, snapshot: makeSnap({ missed: ["slq.s2.dxy-confirmed"], r: null }), mistakeTags: ["no dxy confirmation"] }),
    ];

    const s = pickWeeklyExamples(trades, { monday: "2026-11-16" });
    expect(s.profitableRuleBreak).toBeNull();
    expect(s.disciplinedLoss).toBeNull();
    expect(s.recurringMistake).toMatchObject({
      value: "no dxy confirmation",
      window: "week",
      trades: 2,
      withR: 0,
      netR: null,
      costR: null,
    });
  });

  it("marks alreadyShownAbove when Slot 3's only this-week trade was already selected in Slot 1", () => {
    const trades: ReviewSpotlightTradeInput[] = [
      makeTrade({ id: "prior-chased", day: "2026-11-04", r: -1.0, snapshot: makeSnap({ missed: ["slq.s2.dxy-confirmed"], r: -1.0 }), mistakeTags: ["market chased"] }),
      makeTrade({ id: "week-lucky", day: "2026-11-16", r: 1.9, snapshot: makeSnap({ missed: ["slq.s2.dxy-confirmed"], r: 1.9 }), mistakeTags: ["market chased"] }),
    ];

    const s = pickWeeklyExamples(trades, { monday: "2026-11-16" });
    expect(s.profitableRuleBreak?.trade.id).toBe("week-lucky");
    expect(s.recurringMistake?.trade.id).toBe("week-lucky");
    expect(s.recurringMistake?.alreadyShownAbove).toBe(true);
  });
});

describe("weekReview on a quiet week", () => {
  it("shows the journal days and links only to weeks that exist", () => {
    const day = (date: string, journaled: boolean) => ({ date, weekday: true, journaled, traded: false, isToday: false, score: { perfect: journaled ? true : null } });
    const v = weekReview({
      monday: "2026-11-09",
      recap: null,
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
    expect(v.spotlight).toEqual({ profitableRuleBreak: null, disciplinedLoss: null, recurringMistake: null });
    expect(v.ungradedCount).toBe(0);
    // The picker stops at the earliest week: just this one.
    expect(v.weeks.map((w) => [w.monday, w.current, w.reviewed])).toEqual([["2026-11-09", true, false]]);
    expect(v.figures).toMatchObject({ trades: 0, net: null, journaled: 2, disciplined: 2, streak: { current: 2, best: 2 } });
    // An unjournaled no-trade day is skipped, never a break.
    expect(v.prevHref).toBeNull();
    expect(v.nextHref).toBeNull();
    expect(v.suggestion).toBeNull();
    expect(v.fixFirst).toBeNull();
    expect(v.change).toBeNull();
    expect(v.results).toBeNull();
    expect(v.insights).toEqual([]);
  });
});
