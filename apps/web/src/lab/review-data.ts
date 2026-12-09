/**
 * The weekly review on the fixture month (audit P1-2, lab for Checkpoint A): the same builder the
 * live page runs (`lib/review/week.ts`), on the lab's recaps, Progress days and the three template
 * models. The lab's now is Thu 19 Nov 2026, so the newest week to review is 9–13 Nov.
 *
 * Three states: 2 Nov (busy, not reviewed yet), 9 Nov (a saved sample review, which feeds the
 * lab Today card's "Rule to watch") and 26 Oct (a quiet week with no trades, sample journal days).
 */
import { activeRules, modelTemplate, type ModelTemplateKey } from "@chartemis/core";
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


/** Week of 9 Nov, reviewed (a sample): the rule to watch is the week's suggestion, so 16 Nov's Today shows it. */
const SAVED_WATCH = (() => {
  const v = build("2026-11-09", null);
  return v.suggestion?.ruleId ?? null;
})();

const SAVED: Readonly<Record<string, SavedReview>> = {
  "2026-11-09": {
    keep: "Sample review: closing every trading day in the journal.",
    stop: "Sample review: taking an entry before the rule to watch is met.",
    try: "Sample review: checking the rule to watch before every entry.",
    watchRuleId: SAVED_WATCH,
    savedLabel: "Sat 14 Nov, 10:20",
    rev: 1,
  },
};

function build(monday: string, saved: SavedReview | null): RepWeekReview {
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
  });
}

export function labWeekReview(monday: string): RepWeekReview | null {
  if (!(LAB_REVIEW_WEEKS as readonly string[]).includes(monday)) return null;
  return build(monday, SAVED[monday] ?? null);
}

/** The lab Today card's line (week of 16 Nov): the rule watched since the 9 Nov review, kept so far this week. */
export function labRuleToWatch(): { readonly text: string; readonly model: string; readonly line: string; readonly href: string } | null {
  const rule = LAB_REVIEW_RULES.find((r) => r.id === SAVED["2026-11-09"]!.watchRuleId);
  if (!rule) return null;
  const graded = KEYS.flatMap((k) => gradedTrades(k)).filter((g) => {
    const dom = Number(g.trade.day.split(" ")[0]);
    return dom >= 16 && dom <= 20;
  });
  return { text: rule.text, model: rule.model, line: watchLine(watchProgress(rule.id, graded)), href: labReviewHref("2026-11-09") };
}
