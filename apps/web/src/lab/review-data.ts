/**
 * The weekly review on the fixture month (audit P1-2, lab for Checkpoint A): the same builder the
 * live page runs (`lib/review/week.ts`), on the lab's recaps, Progress days and the three template
 * models. The lab's now is Thu 19 Nov 2026, so the newest week to review is 9–13 Nov.
 *
 * States: 9 Nov reviewed (a sample, feeding the lab Today card's "Rule to watch") and the same week
 * not reviewed yet (`/new`); 2 Nov reviewed (its rule is the one 9 Nov looks back on); 26 Oct, a
 * quiet week with no trades and sample journal days.
 */
import { activeRules, modelTemplate, type ModelTemplateKey } from "@chartemis/core";
import { addDays, ruleMarks } from "@/lib/review/week";
import { TRADE_ROWS } from "./trades-data";
import { recapId } from "@/lib/reports/recaps";
import { latestReviewWeek, watchLine, watchProgress, weekReview, type RepWeekReview, type ReviewDay, type ReviewRuleOption, type SavedReview } from "@/lib/review/week";
import { gradedTrades } from "./next-models-data";
import { PROGRESS_DAYS } from "./progress-data";
import { labRecap } from "./reports-5d";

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

function build(monday: string, saved: SavedReview | null, previous: SavedReview | null): RepWeekReview {
  const id = recapId("weekly", monday);
  const recap = labRecap(id);
  return weekReview({
    monday,
    recap,
    recapHref: recap ? `/lab/reports/recaps/${id}` : null,
    // The quiet week reads only its own sample days, so the fixture month's streak is unchanged.
    days: monday < "2026-11-02" ? QUIET_DAYS : PROGRESS_DAYS,
    rules: LAB_REVIEW_RULES,
    saved,
    latest: LAB_REVIEW_LATEST,
    earliest: EARLIEST,
    hrefOf: labReviewHref,
    trades: tradesIn(monday).map((t) => ({ day: dayOf(t), r: t.r })),
    graded: gradedIn(monday),
    previousWatch: LAB_REVIEW_RULES.find((r) => r.id === previous?.watchRuleId) ?? null,
    reviewed: REVIEWED,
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
