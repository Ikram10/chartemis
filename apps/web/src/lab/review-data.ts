/**
 * The weekly review on the fixture month (audit P1-2, #172 Wave 3 lab build): the same pure
 * builder the live page runs (`lib/review/week.ts`), on the lab's recaps, Progress days and the
 * three template models. The lab's now is Thu 19 Nov 2026, so the newest week to review is 9–13 Nov.
 *
 * Canonical states (untouched `FIXTURE_TRADES`):
 * - 9 Nov reviewed (a sample, feeding the lab Today card's "Rule to watch") and `/new`
 * - 2 Nov reviewed (its rule is the one 9 Nov looks back on) and `/new`
 * - 26 Oct, a quiet week with no trades, sample journal days, and a prior watched rule for carry-over
 *
 * Explicit sample routes (`#172` Wave 3):
 * - `/lab/review/sample-full`: all 3 spotlight slots (profitable rule break, disciplined loss,
 *   in-week recurring mistake) with note excerpts & screenshots, plus `LastWatch` with misses
 * - `/lab/review/sample-incomplete`: 2 of 4 trades not graded yet, partial spotlight with
 *   `Passed model · 4/5` disciplined loss and 4-week fallback recurring mistake (`W2 B`)
 */
import { activeRules, modelTemplate, snapshotOf, TAG_LIBRARY_TEMPLATE, type ModelTemplateKey, type RuleResults } from "@chartemis/core";
import { HARD_RULE_MISSED } from "@/components/flags";
import { edgeScan, recapId, type RepRecap } from "@/lib/reports/recaps";
import {
  addDays,
  latestReviewWeek,
  ruleMarks,
  watchLine,
  watchProgress,
  weekReview,
  type RepWeekReview,
  type ReviewDay,
  type ReviewRuleOption,
  type ReviewSpotlightTradeInput,
  type SavedReview,
} from "@/lib/review/week";
import { FIXTURE_SECTIONS, hardRuleFor } from "./fixture-review";
import { fixtureTagDescription } from "./fixture-tags";
import type { FixtureTrade } from "./fixtures";
import { gradedTrades, isAPlusSnapshot } from "./next-models-data";
import { PROGRESS_DAYS } from "./progress-data";
import { labRecap } from "./reports-5d";
import { FIXTURE_TAGS } from "./trade-page-data";
import { labTradeScreenshots } from "./trade-attachments";
import { TRADE_ROWS } from "./trades-data";

export const LAB_REVIEW_TODAY = "2026-11-19";
export const LAB_REVIEW_LATEST = latestReviewWeek(LAB_REVIEW_TODAY);
/** The first week shown: the quiet sample week before the fixture month. */
const EARLIEST = "2026-10-26";
export const LAB_REVIEW_WEEKS = ["2026-11-09", "2026-11-02", "2026-10-26"] as const;
export const labReviewHref = (monday: string) => `/lab/review/${monday}`;

const KEYS: readonly ModelTemplateKey[] = ["slq", "smc", "smc-2-0"];

/** Every active Check and Hard rule of the three template models (Info rules aren't graded, so can't be watched). */
export const LAB_REVIEW_RULES: readonly ReviewRuleOption[] = KEYS.flatMap((k) => {
  const m = modelTemplate(k);
  return activeRules(m)
    .filter(({ rule }) => rule.kind !== "info")
    .map(({ rule }) => ({ id: rule.id, text: rule.text, model: m.name }));
});

/** A quiet week (sample): no trades; journaled Mon, Tue and Thu. */
const QUIET_DAYS: readonly ReviewDay[] = [26, 27, 28, 29, 30].map((d) => ({
  date: `2026-10-${d}`,
  weekday: true,
  journaled: d === 26 || d === 27 || d === 29,
  traded: false,
  isToday: false,
  score: { perfect: d === 26 || d === 27 || d === 29 ? true : null },
}));

/** A fixture trade's day (every fixture trade closes the day it opened) and its close order. */
const dayOf = (t: { readonly openedAt: string }) => t.openedAt.slice(0, 10);
const order = (a: { openedAt: string; closedAt: string }, b: { openedAt: string; closedAt: string }) =>
  dayOf(a) === dayOf(b) ? (a.closedAt < b.closedAt ? -1 : 1) : dayOf(a) < dayOf(b) ? -1 : 1;
const inWeek = (monday: string) => (t: { readonly openedAt: string }) => dayOf(t) >= monday && dayOf(t) <= addDays(monday, 4);
/** The fixture trades closed in a week, in close order. */
const tradesIn = (monday: string) => TRADE_ROWS.map((r) => r.fixture).filter(inWeek(monday)).sort(order);
const ALL_GRADED = KEYS.flatMap((k) => gradedTrades(k));
const gradedIn = (monday: string) => ALL_GRADED.filter((g) => inWeek(monday)(g.trade)).sort((a, b) => order(a.trade, b.trade));

const TAG_VALUE = new Map(TAG_LIBRARY_TEMPLATE.flatMap((c) => c.tags.map((t) => [t.id, t.value] as const)));
const MISTAKE_DESCRIPTIONS: Readonly<Record<string, string>> = Object.fromEntries(
  (TAG_LIBRARY_TEMPLATE.find((c) => c.id === "mistakes")?.tags ?? []).flatMap((t) => (t.description ? [[t.value, t.description]] : [])),
);

function fixtureBreakReason(t: FixtureTrade): string | null {
  if (!t.ruleBreak) return null;
  if (t.autoFail) return `${HARD_RULE_MISSED}: ${hardRuleFor(t.model, t.autoFail).text}`;
  const failed = t.failedStars.map((n) => FIXTURE_SECTIONS.find((s) => s.star === n)?.title ?? `Section ${n}`);
  return failed.length ? `${failed.join(", ")} failed` : "Rule break";
}

function formatSetupContext(setup: string, windowLabel: string): string {
  const clean = setup
    .replace(/^slq\s+/i, "")
    .replace(/\basia\b/gi, "Asia")
    .replace(/\blondon\b/gi, "London")
    .replace(/\bny\b/gi, "NY");
  const titled = clean.charAt(0).toUpperCase() + clean.slice(1);
  return `${titled} · ${windowLabel}`;
}

/** Canonical fixture trades shaped for `pickWeeklyExamples` (leaves `FIXTURE_TRADES` untouched). */
const ALL_SPOTLIGHT_TRADES: readonly ReviewSpotlightTradeInput[] = TRADE_ROWS.map(({ fixture: t, slug }) => {
  const g = ALL_GRADED.find((x) => x.trade.day === t.day && x.trade.time === t.time) ?? null;
  const href = `/lab/trade/${slug}`;
  const isSixteen = t.day === "16 Nov";
  return {
    id: slug,
    day: dayOf(t),
    closedAt: `${dayOf(t)}T${t.closedAt}`,
    title: `${t.day} · ${t.pair} ${t.direction.toLowerCase()} · ${t.model}`,
    href,
    strategyHref: `${href}?tab=strategy`,
    notesHref: `${href}?pane=notes`,
    attachmentsHref: `${href}?tab=attachments`,
    r: t.r,
    setupContext: formatSetupContext(t.setup, t.window),
    snapshot: g?.snapshot ?? null,
    aPlus: g ? isAPlusSnapshot(g.snapshot) : false,
    executionStars: null,
    breakReason: fixtureBreakReason(t),
    mistakeTags: FIXTURE_TAGS[t.day]?.mistakes ?? [],
    evidence: isSixteen
      ? {
          hasNote: true,
          noteExcerpt: "Sample note: your own words about the trade go here, beside its figures and grade.",
          screenshotCount: labTradeScreenshots(slug).length,
        }
      : { hasNote: false, noteExcerpt: null, screenshotCount: 0 },
  };
});

const REVIEWED: ReadonlySet<string> = new Set(["2026-11-02", "2026-11-09"]);

/** A saved sample review watches that week's suggested rule. */
const suggested = (monday: string) => build(monday, null, null).suggestion?.ruleId ?? null;
const sample = (watchRuleId: string | null, savedLabel: string): SavedReview => ({
  keep: "Sample review: closing every trading day in the journal.",
  stop: "Sample review: taking an entry before the rule to watch is met.",
  try: "Sample review: checking the rule to watch before every entry.",
  watchRuleId,
  savedLabel,
  rev: 1,
});
const SAVED: Readonly<Record<string, SavedReview>> = {
  "2026-11-02": sample(suggested("2026-11-02"), "Sat 7 Nov, 09:40"),
  "2026-11-09": sample(suggested("2026-11-09"), "Sat 14 Nov, 10:20"),
};

/** Prior watched rule for the quiet 26 Oct sample week, exercising zero-trade continuity and carry-over. */
const QUIET_PRIOR_WATCH = LAB_REVIEW_RULES.find((r) => r.id === "slq.s4.limit-order") ?? null;

function build(monday: string, saved: SavedReview | null, previous: SavedReview | null): RepWeekReview {
  const id = recapId("weekly", monday);
  const recap = labRecap(id);
  const prevWatch =
    monday === EARLIEST
      ? QUIET_PRIOR_WATCH
      : (LAB_REVIEW_RULES.find((r) => r.id === previous?.watchRuleId) ?? null);
  return weekReview({
    monday,
    recap,
    before: { recap: labRecap(recapId("weekly", addDays(monday, -7))), graded: gradedIn(addDays(monday, -7)) },
    // The quiet week reads only its own sample days, so the fixture month's streak is unchanged.
    days: monday < "2026-11-02" ? QUIET_DAYS : PROGRESS_DAYS,
    rules: LAB_REVIEW_RULES,
    saved,
    latest: LAB_REVIEW_LATEST,
    earliest: EARLIEST,
    hrefOf: labReviewHref,
    trades: tradesIn(monday).map((t) => ({ day: dayOf(t), r: t.r })),
    graded: gradedIn(monday),
    previousWatch: prevWatch,
    reviewed: REVIEWED,
    spotlightTrades: ALL_SPOTLIGHT_TRADES,
    mistakeDescriptions: MISTAKE_DESCRIPTIONS,
    mistakeDrillDownHref: () => "/lab/trades/table",
    gradeHref: "/lab/grade/19-nov",
  });
}

/** A lab week; `fresh` shows it as not reviewed yet. */
export function labWeekReview(monday: string, fresh = false): RepWeekReview | null {
  if (!(LAB_REVIEW_WEEKS as readonly string[]).includes(monday)) return null;
  return build(monday, fresh ? null : (SAVED[monday] ?? null), SAVED[addDays(monday, -7)] ?? null);
}

/** The lab Today card's line (week of 16 Nov): the rule watched since the 9 Nov review, one mark per graded trade so far. */
export function labRuleToWatch(): { readonly text: string; readonly model: string; readonly line: string; readonly marks: readonly ("met" | "missed")[]; readonly href: string } | null {
  const rule = LAB_REVIEW_RULES.find((r) => r.id === SAVED["2026-11-09"]!.watchRuleId);
  if (!rule) return null;
  const graded = gradedIn("2026-11-16");
  return { text: rule.text, model: rule.model, line: watchLine(watchProgress(rule.id, graded)), marks: ruleMarks(rule.id, graded), href: labReviewHref("2026-11-09") };
}

/* ----------------------------------------------------- Explicit Wave 3 lab sample states ----------------------------------------------------- */

function sampleSnapshot(modelKey: ModelTemplateKey, missedIds: readonly string[], r: number, gradedAt: string) {
  const model = modelTemplate(modelKey);
  const results: Record<string, "met" | "missed" | "na"> = {};
  for (const { rule } of activeRules(model)) {
    if (rule.kind !== "info") results[rule.id] = "met";
  }
  if (modelKey === "slq") {
    results["slq.s2.v2-m5-manipulation"] = "na";
    results["slq.s5.ny-fixed-2r"] = "na";
  }
  for (const id of missedIds) {
    if (id in results) results[id] = "missed";
  }
  return snapshotOf({
    model,
    results: results as RuleResults,
    reasons: {},
    outcome: Math.abs(r) <= 0.1 ? "breakeven" : r > 0 ? "winner" : "loser",
    discretionary: false,
    gradedAt,
    riskCapPct: 1,
    riskPct: 1,
    r,
    tagValue: (id) => TAG_VALUE.get(id) ?? id,
  });
}

const SAMPLE_WEEK_MONDAY = "2026-11-16";
const SAMPLE_DAYS_16: readonly ReviewDay[] = [16, 17, 18, 19, 20].map((d) => ({
  date: `2026-11-${d}`,
  weekday: true,
  journaled: true,
  traded: d !== 20,
  isToday: false,
  score: { perfect: true },
}));

/**
 * `/lab/review/sample-full`: explicitly labelled sample week showing all 3 spotlight slots
 * (Profitable rule break, Disciplined loss with A+ laurel, in-week Recurring mistake with C05 dual
 * figures and distinct representative trade), note excerpts + screenshot counts (`W3 A`),
 * `LastWatch` with misses, remaining rule break deduplication (`W1 A`), and `WatchPicker` search (`W5 A`).
 */
export function labSampleFullReview(): RepWeekReview {
  const sLucky = sampleSnapshot("slq", ["slq.s2.dxy-confirmed", "slq.s4.limit-order"], 1.95, "2026-11-16T09:57:00Z");
  const sGoodLoss = sampleSnapshot("smc", [], -1.05, "2026-11-17T15:21:00Z");
  const sChased1 = sampleSnapshot("smc-2-0", ["smc-2-0.s2.m5-liquidation", "smc-2-0.s3.m1-mss"], -1.06, "2026-11-18T08:36:00Z");
  const sChased2 = sampleSnapshot("slq", ["slq.s4.limit-order", "slq.s5.no-early-exit"], -1.05, "2026-11-19T09:57:00Z");
  const sClean1 = sampleSnapshot("slq", [], 2.75, "2026-11-20T10:15:00Z");
  const sClean2 = sampleSnapshot("smc", [], 1.9, "2026-11-20T14:20:00Z");

  const sampleTrades: readonly ReviewSpotlightTradeInput[] = [
    {
      id: "sample-16-nov",
      day: "2026-11-16",
      closedAt: "2026-11-16T12:59:00Z",
      title: "16 Nov · EUR/USD long · SLQ",
      href: "/lab/trade/16-nov",
      strategyHref: "/lab/trade/16-nov?tab=strategy",
      notesHref: "/lab/trade/16-nov?pane=notes",
      attachmentsHref: "/lab/trade/16-nov?tab=attachments",
      r: 1.95,
      snapshot: sLucky,
      aPlus: false,
      executionStars: 2,
      breakReason: `${HARD_RULE_MISSED}: DXY correlation confirmed.`,
      mistakeTags: ["no dxy confirmation"],
      evidence: {
        hasNote: true,
        noteExcerpt: "Sample note: entered NY sweep before DXY confirmed; reached 2R by momentum rather than setup quality.",
        screenshotCount: labTradeScreenshots("16-nov").length,
      },
    },
    {
      id: "sample-17-nov",
      day: "2026-11-17",
      closedAt: "2026-11-17T15:21:00Z",
      title: "17 Nov · USD/CAD long · Traditional SMC",
      href: "/lab/trade/17-nov",
      strategyHref: "/lab/trade/17-nov?tab=strategy",
      notesHref: "/lab/trade/17-nov?pane=notes",
      attachmentsHref: "/lab/trade/17-nov?tab=attachments",
      r: -1.05,
      setupContext: "NY sweep London · 1 - 2pm",
      snapshot: sGoodLoss,
      aPlus: true,
      executionStars: 5,
      breakReason: null,
      mistakeTags: [],
      evidence: {
        hasNote: true,
        noteExcerpt: "Sample note: clean NY sweep of London low and M15 BOS, stopped cleanly at invalidation with zero deviation.",
        screenshotCount: labTradeScreenshots("17-nov").length,
      },
    },
    {
      id: "sample-18-nov",
      day: "2026-11-18",
      closedAt: "2026-11-18T08:36:00Z",
      title: "18 Nov · EUR/USD long · SMC 2.0",
      href: "/lab/trade/18-nov",
      strategyHref: "/lab/trade/18-nov?tab=strategy",
      notesHref: "/lab/trade/18-nov?pane=notes",
      attachmentsHref: "/lab/trade/18-nov?tab=attachments",
      r: -1.06,
      snapshot: sChased1,
      aPlus: false,
      executionStars: 2,
      breakReason: "Area of Interest, Trigger failed",
      mistakeTags: ["market chased"],
      evidence: {
        hasNote: true,
        noteExcerpt: "Sample note: chased price at market after the M5 liquidation entry missed by 0.6 pips.",
        screenshotCount: labTradeScreenshots("18-nov").length,
      },
    },
    {
      id: "sample-19-nov",
      day: "2026-11-19",
      closedAt: "2026-11-19T09:57:00Z",
      title: "19 Nov · EUR/USD short · SLQ",
      href: "/lab/trade/19-nov",
      strategyHref: "/lab/trade/19-nov?tab=strategy",
      notesHref: "/lab/trade/19-nov?pane=notes",
      attachmentsHref: "/lab/trade/19-nov?tab=attachments",
      r: -1.05,
      snapshot: sChased2,
      aPlus: false,
      executionStars: 2,
      breakReason: "Entry, Management failed",
      mistakeTags: ["market chased"],
      evidence: {
        hasNote: false,
        noteExcerpt: null,
        screenshotCount: labTradeScreenshots("19-nov").length,
      },
    },
    {
      id: "sample-20-nov-a",
      day: "2026-11-20",
      closedAt: "2026-11-20T10:15:00Z",
      title: "20 Nov · EUR/USD long · SLQ",
      href: "/lab/trade/5-nov",
      r: 2.75,
      snapshot: sClean1,
      aPlus: true,
      executionStars: 5,
      mistakeTags: [],
    },
    {
      id: "sample-20-nov-b",
      day: "2026-11-20",
      closedAt: "2026-11-20T14:20:00Z",
      title: "20 Nov · USD/CAD short · Traditional SMC",
      href: "/lab/trade/12-nov",
      r: 1.9,
      snapshot: sClean2,
      aPlus: true,
      executionStars: 4,
      mistakeTags: [],
    },
  ];

  const graded = sampleTrades.map((t) => ({ snapshot: t.snapshot! }));
  const scan = edgeScan(graded);
  const netR = sampleTrades.reduce((s, t) => s + (t.r ?? 0), 0);
  const sampleRecap: RepRecap = {
    id: recapId("weekly", SAMPLE_WEEK_MONDAY),
    kind: "weekly",
    label: "Week of 16 Nov",
    created: "Sample",
    rangeLabel: "16–20 Nov 2026",
    trades: sampleTrades.length,
    accountLabel: "FTMO 100k · Challenge",
    sample: true,
    viewed: false,
    href: "/lab/review",
    stats: {
      trades: sampleTrades.length,
      net: { r: netR, usd: netR * 1000, pips: 84 },
      winRatePct: 50,
      profitFactor: 2.09,
      expectancyR: netR / sampleTrades.length,
      expectancyTrades: sampleTrades.length,
    },
    discipline: { score: 83, graded: sampleTrades.length },
    byModel: [],
    bySetup: [],
    ruleBreaks: {
      trades: [
        { id: "sample-16-nov", href: "/lab/trade/16-nov", title: "16 Nov · EUR/USD long · SLQ", r: 1.95, reason: `${HARD_RULE_MISSED}: DXY correlation confirmed.` },
        { id: "sample-18-nov", href: "/lab/trade/18-nov", title: "18 Nov · EUR/USD long · SMC 2.0", r: -1.06, reason: "Area of Interest, Trigger failed" },
        { id: "sample-19-nov", href: "/lab/trade/19-nov", title: "19 Nov · EUR/USD short · SLQ", r: -1.05, reason: "Entry, Management failed" },
      ],
      netR: 1.95 - 1.06 - 1.05,
    },
    recurringMistakes: [{ value: "market chased", trades: 2 }],
    fixFirst: { kind: "cost", value: "market chased", costR: -2.11 - 2 * 1.2, trades: 2, cleanTrades: 3, cleanAvgR: 1.2 },
    mistakeDescriptions: {
      "market chased": fixtureTagDescription("mistakes", "market chased") ?? "",
      "no dxy confirmation": fixtureTagDescription("mistakes", "no dxy confirmation") ?? "",
    },
    backHref: "/lab/reports/recaps",
    insights: [],
    edgeScan: scan,
  };

  return weekReview({
    monday: SAMPLE_WEEK_MONDAY,
    recap: sampleRecap,
    before: { recap: labRecap("weekly-2026-11-09"), graded: gradedIn("2026-11-09") },
    days: [...PROGRESS_DAYS.filter((d) => d.date < SAMPLE_WEEK_MONDAY), ...SAMPLE_DAYS_16],
    rules: LAB_REVIEW_RULES,
    saved: null,
    latest: SAMPLE_WEEK_MONDAY,
    earliest: EARLIEST,
    hrefOf: (m) => (m === SAMPLE_WEEK_MONDAY ? "/lab/review/sample-full" : labReviewHref(m)),
    trades: sampleTrades.map((t) => ({ day: t.day, r: t.r })),
    graded,
    previousWatch: LAB_REVIEW_RULES.find((r) => r.id === "slq.s4.limit-order") ?? null,
    reviewed: REVIEWED,
    spotlightTrades: sampleTrades,
    mistakeDescriptions: MISTAKE_DESCRIPTIONS,
    mistakeDrillDownHref: () => "/lab/trades/table",
    gradeHref: "/lab/grade/19-nov",
    sampleNote: "Sample week",
  });
}

/**
 * `/lab/review/sample-incomplete`: explicitly labelled sample week with `2 of 4 trades not graded yet`,
 * showing the non-blocking incomplete-grades prompt, `From 2 of 4 graded trades`, a `Passed model · 4/5`
 * disciplined loss (note-only evidence strip), and the `W2 B` 4-week fallback recurring mistake
 * (`× 1 this week · 3rd time in 4 weeks`).
 */
export function labSampleIncompleteReview(): RepWeekReview {
  const sPassedLoss = sampleSnapshot("slq", ["slq.s5.no-early-exit"], -1.04, "2026-11-16T12:59:00Z");
  const sChasedThisWeek = sampleSnapshot("smc", ["smc.s3.entry-fvg-ob", "smc.s4.limit-order"], -1.06, "2026-11-17T15:21:00Z");
  // Prior-week occurrences within the trailing 4 Mon–Fri weeks [2026-10-26, 2026-11-20] for W2 B fallback.
  const sPriorChased1 = sampleSnapshot("slq", ["slq.s4.limit-order", "slq.s5.no-early-exit"], -1.05, "2026-11-03T13:52:00Z");
  const sPriorChased2 = sampleSnapshot("slq", ["slq.s4.limit-order", "slq.s5.no-early-exit"], -0.95, "2026-10-28T13:30:00Z");
  const sPriorClean1 = sampleSnapshot("smc", [], 2.1, "2026-11-05T11:06:00Z");
  const sPriorClean2 = sampleSnapshot("smc", [], 1.5, "2026-11-12T10:20:00Z");

  const weekTrades: readonly ReviewSpotlightTradeInput[] = [
    {
      id: "inc-16-nov",
      day: "2026-11-16",
      closedAt: "2026-11-16T12:59:00Z",
      title: "16 Nov · EUR/USD long · SLQ",
      href: "/lab/trade/16-nov",
      strategyHref: "/lab/trade/16-nov?tab=strategy",
      notesHref: "/lab/trade/16-nov?pane=notes",
      attachmentsHref: "/lab/trade/16-nov?tab=attachments",
      r: -1.04,
      setupContext: "NY sweep London · 12 - 1pm",
      snapshot: sPassedLoss,
      aPlus: false,
      executionStars: 4,
      mistakeTags: [],
      evidence: {
        hasNote: true,
        noteExcerpt: "Sample note: entry matched model; minor management slip did not trigger a rule break.",
        screenshotCount: labTradeScreenshots("16-nov").length,
      },
    },
    {
      id: "inc-17-nov",
      day: "2026-11-17",
      closedAt: "2026-11-17T15:21:00Z",
      title: "17 Nov · USD/CAD long · Traditional SMC",
      href: "/lab/trade/17-nov",
      strategyHref: "/lab/trade/17-nov?tab=strategy",
      notesHref: "/lab/trade/17-nov?pane=notes",
      attachmentsHref: "/lab/trade/17-nov?tab=attachments",
      r: -1.06,
      snapshot: sChasedThisWeek,
      aPlus: false,
      executionStars: 2,
      breakReason: "Trigger, Entry failed",
      mistakeTags: ["market chased"],
      evidence: {
        hasNote: false,
        noteExcerpt: null,
        screenshotCount: labTradeScreenshots("17-nov").length,
      },
    },
    {
      id: "inc-18-nov",
      day: "2026-11-18",
      closedAt: "2026-11-18T08:36:00Z",
      title: "18 Nov · EUR/USD long · SMC 2.0",
      href: "/lab/trade/18-nov",
      r: 1.85,
      snapshot: null,
    },
    {
      id: "inc-19-nov",
      day: "2026-11-19",
      closedAt: "2026-11-19T09:57:00Z",
      title: "19 Nov · EUR/USD short · SLQ",
      href: "/lab/trade/19-nov",
      r: 1.95,
      snapshot: null,
    },
  ];

  const trailingHistory: readonly ReviewSpotlightTradeInput[] = [
    {
      id: "hist-03-nov",
      day: "2026-11-03",
      closedAt: "2026-11-03T13:52:00Z",
      title: "3 Nov · EUR/USD short · SLQ",
      href: "/lab/trade/3-nov",
      r: -1.05,
      snapshot: sPriorChased1,
      mistakeTags: ["market chased"],
    },
    {
      id: "hist-28-oct",
      day: "2026-10-28",
      closedAt: "2026-10-28T13:30:00Z",
      title: "28 Oct · EUR/USD short · SLQ",
      href: "/lab/trade/3-nov",
      r: -0.95,
      snapshot: sPriorChased2,
      mistakeTags: ["market chased"],
    },
    {
      id: "hist-05-nov",
      day: "2026-11-05",
      closedAt: "2026-11-05T11:06:00Z",
      title: "5 Nov · EUR/USD long · Traditional SMC",
      href: "/lab/trade/5-nov",
      r: 2.1,
      snapshot: sPriorClean1,
      mistakeTags: [],
    },
    {
      id: "hist-12-nov",
      day: "2026-11-12",
      closedAt: "2026-11-12T10:20:00Z",
      title: "12 Nov · USD/CAD short · Traditional SMC",
      href: "/lab/trade/12-nov",
      r: 1.5,
      snapshot: sPriorClean2,
      mistakeTags: [],
    },
  ];

  const graded = weekTrades.filter((t) => t.snapshot !== null).map((t) => ({ snapshot: t.snapshot! }));
  const scan = edgeScan(graded);
  const netR = weekTrades.reduce((s, t) => s + (t.r ?? 0), 0);
  const sampleRecap: RepRecap = {
    id: recapId("weekly", SAMPLE_WEEK_MONDAY),
    kind: "weekly",
    label: "Week of 16 Nov",
    created: "Sample",
    rangeLabel: "16–20 Nov 2026",
    trades: weekTrades.length,
    accountLabel: "FTMO 100k · Challenge",
    sample: true,
    viewed: false,
    href: "/lab/review",
    stats: {
      trades: weekTrades.length,
      net: { r: netR, usd: netR * 1000, pips: 34 },
      winRatePct: 50,
      profitFactor: 1.81,
      expectancyR: netR / weekTrades.length,
      expectancyTrades: weekTrades.length,
    },
    discipline: { score: 70, graded: graded.length },
    byModel: [],
    bySetup: [],
    ruleBreaks: {
      trades: [{ id: "inc-17-nov", href: "/lab/trade/17-nov", title: "17 Nov · USD/CAD long · Traditional SMC", r: -1.06, reason: "Trigger, Entry failed" }],
      netR: -1.06,
    },
    recurringMistakes: [],
    fixFirst: { kind: "cost", value: "market chased", costR: -0.02, trades: 1, cleanTrades: 1, cleanAvgR: -1.04 },
    mistakeDescriptions: {
      "market chased": fixtureTagDescription("mistakes", "market chased") ?? "",
    },
    backHref: "/lab/reports/recaps",
    insights: [],
    edgeScan: scan,
  };

  return weekReview({
    monday: SAMPLE_WEEK_MONDAY,
    recap: sampleRecap,
    days: [...PROGRESS_DAYS.filter((d) => d.date < SAMPLE_WEEK_MONDAY), ...SAMPLE_DAYS_16],
    rules: LAB_REVIEW_RULES,
    saved: null,
    latest: SAMPLE_WEEK_MONDAY,
    earliest: EARLIEST,
    hrefOf: (m) => (m === SAMPLE_WEEK_MONDAY ? "/lab/review/sample-incomplete" : labReviewHref(m)),
    trades: weekTrades.map((t) => ({ day: t.day, r: t.r })),
    graded,
    previousWatch: LAB_REVIEW_RULES.find((r) => r.model === "SMC 2.0") ?? null,
    reviewed: REVIEWED,
    spotlightTrades: [...trailingHistory, ...weekTrades],
    mistakeDescriptions: MISTAKE_DESCRIPTIONS,
    mistakeDrillDownHref: () => "/lab/trades/table",
    gradeHref: "/lab/grade/19-nov",
    ungradedCount: 2,
    sampleNote: "Sample incomplete week",
  });
}
