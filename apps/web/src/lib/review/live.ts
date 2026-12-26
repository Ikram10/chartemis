import "server-only";
import { cutNote } from "./cut-note";
import { activeRules } from "@chartemis/core";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { JOURNAL_SCOPE, loadDataset, MAX_TRADES } from "@/lib/analytics/dataset";
import { sharedBreakeven } from "@/lib/backtest/live-stats-input";
import { loadJournal } from "@/lib/journal/data";
import { loadLibrary } from "@/lib/models/data";
import { dayLabel } from "@/lib/dashboard/figures";
import { pairLabel, rangeLabel } from "@/lib/format";
import { tagLabel } from "@/lib/tags/label";
import { breakReason, categoryOf, liveWeekRecap } from "@/lib/reports/live-5d";
import { loadInsights } from "@/lib/insights/live";
import { createClient } from "@/lib/supabase/server";
import { withEvidence } from "./evidence";
import { mistakeHref, REVIEW_PRIVACY } from "./links";
import { addDays, latestReviewWeek, mondayOf, ruleMarks, watchLine, watchProgress, weekReview, type RepWeekReview, type ReviewRuleOption, type RuleMark, type SavedReview } from "./week";

/** The live page's address for a week. */
export const reviewHref = (monday: string) => `/review/${monday}`;

interface SavedRow {
  readonly week_start: string;
  readonly keep_line: string | null;
  readonly stop_line: string | null;
  readonly try_line: string | null;
  readonly watch_rule_id: string | null;
  readonly rev: number;
  readonly updated_at: string;
}

/** "Sat 14 Nov, 10:20" in your zone. */
export function savedLabel(at: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone }).formatToParts(new Date(at));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")}, ${get("hour")}:${get("minute")}`;
}

/** A stored row as the page reads it; a row left with no line and no rule (its rule went with its model) is no review. */
export function savedOf(row: SavedRow, timeZone: string): SavedReview | null {
  if (!row.keep_line && !row.stop_line && !row.try_line && !row.watch_rule_id) return null;
  return { keep: row.keep_line ?? "", stop: row.stop_line ?? "", try: row.try_line ?? "", watchRuleId: row.watch_rule_id, savedLabel: savedLabel(row.updated_at, timeZone), rev: row.rev };
}

/** Your reviews, newest first (one a week, so a few hundred at most in years). Throws on a failed read. */
const loadSavedRows = cache(async (): Promise<SavedRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("weekly_reviews").select("week_start, keep_line, stop_line, try_line, watch_rule_id, rev, updated_at").order("week_start", { ascending: false }).limit(1000);
  if (error || !data) throw new Error("Could not read your weekly reviews");
  return data;
});

/** Every active Check and Hard rule of your active models (Info rules aren't graded, so can't be watched). */
export const loadReviewRules = cache(async (pathname: string): Promise<ReviewRuleOption[]> => {
  const library = await loadLibrary(pathname);
  return library.entries
    .filter((e) => !e.model.archived)
    .flatMap((e) => activeRules(e.model).filter(({ rule }) => rule.kind !== "info").map(({ rule }) => ({ id: rule.id, text: rule.text, model: e.model.name })));
});

export type LiveReview =
  | { readonly kind: "needs-zone" }
  | { readonly kind: "not-yet"; readonly latest: string }
  | { readonly kind: "ok"; readonly review: RepWeekReview; readonly partial: string | null; readonly notes: readonly string[] };

/**
 * One week's review on your own data (audit P1-2), on the accounts Today and Progress read (every
 * active live account, Q145, Q152), whatever the header selects. Null `monday` = the newest week you
 * can review. Throws on a failed read of the trades, the rules or the reviews; a failed Progress read
 * leaves the day marks and the journal figures out, and says so.
 */
export async function loadWeekReview(pathname: string, monday: string | null): Promise<LiveReview> {
  const journal = await loadJournal(pathname);
  if (!journal.settings) return { kind: "needs-zone" };
  const tz = journal.settings.timeZone;
  const latest = latestReviewWeek(journal.today);
  const week = monday ?? latest;
  if (week > latest) return { kind: "not-yet", latest };
  const [dataset, rules, rows] = await Promise.all([loadDataset(pathname, JOURNAL_SCOPE), loadReviewRules(pathname), loadSavedRows()]);
  const notes: string[] = [];
  if (dataset.unreadableGrades) notes.push(`${dataset.unreadableGrades} ${dataset.unreadableGrades === 1 ? "grade" : "grades"} couldn’t be read, so the rule figures leave ${dataset.unreadableGrades === 1 ? "it" : "them"} out.`);

  const byWeek = new Map(rows.map((r) => [r.week_start, r] as const));
  const saved = byWeek.get(week);
  const previous = byWeek.get(addDays(week, -7));
  const reviewed = new Set(rows.filter((r) => savedOf(r, tz)).map((r) => r.week_start));
  const friday = addDays(week, 4);
  const inWeek = dataset.trades.filter((t) => t.day >= week && t.day <= friday);
  const gradesOf = (trades: typeof inWeek) =>
    trades.flatMap((t) => {
      const g = dataset.grades.get(t.id);
      return g ? [g] : [];
    });
  const graded = gradesOf(inWeek);
  const firsts = [dataset.trades[0]?.day, journal.progress?.days.find((d) => d.journaled)?.date, rows.at(-1)?.week_start].filter((d): d is string => Boolean(d)).sort();
  const library = await loadLibrary(pathname);
  const recapInput = {
    today: journal.today,
    viewed: new Set<string>(),
    accountLabel: dataset.accounts.length === 1 ? dataset.accounts[0]!.name : `${dataset.accounts.length} accounts`,
    library: library.library,
    modelNames: new Map(library.entries.map((e) => [e.model.id, e.model.name] as const)),
    grades: dataset.grades,
    riskChecks: dataset.riskChecks,
    breakevenR: sharedBreakeven(dataset.accounts),
    hrefBase: "/reports/recaps/",
    tradeHrefBase: "/trades/",
    backHref: "/reports/recaps",
  };
  const insights = await loadInsights(pathname, dataset, inWeek);
  if (insights === null) notes.push("Insights couldn’t be worked out just now, so this review leaves them out.");
  else if (insights.undecided.includes("deep-in-drawdown")) notes.push("The insight Near your daily stop couldn’t be decided just now, so its count is left out.");
  const recap = liveWeekRecap(dataset.trades, week, { ...recapInput, insights: insights?.list ?? [] });
  // The week before, for the change line: never from a week the read cut short.
  const beforeWeek = addDays(week, -7);
  const beforeWhole = !dataset.capped || beforeWeek > (dataset.trades[0]?.day ?? "");
  const before = beforeWhole
    ? { recap: liveWeekRecap(dataset.trades, beforeWeek, recapInput), graded: gradesOf(dataset.trades.filter((t) => t.day >= beforeWeek && t.day <= addDays(beforeWeek, 4))) }
    : null;
  const mistakes = categoryOf(library.library, "mistakes");
  const setups = categoryOf(library.library, "setups");
  const from = addDays(week, -21);
  const review = weekReview({
    monday: week,
    recap,
    before,
    days: journal.progress?.days ?? null,
    rules,
    saved: saved ? savedOf(saved, tz) : null,
    latest,
    earliest: firsts[0] ?? null,
    hrefOf: reviewHref,
    trades: inWeek.map((t) => ({ day: t.day, r: t.r })),
    graded,
    gradeHref: "/grade",
    breakevenR: recapInput.breakevenR,
    spotlightTrades: dataset.trades.filter((t) => t.day >= from && t.day <= friday).map((t) => {
      const saved = dataset.grades.get(t.id)?.snapshot;
      const model = recapInput.modelNames.get(saved?.model.id || t.model || "");
      const setup = t.tags.find((tag) => tag.category === setups?.id)?.value;
      return {
        id: t.id,
        day: t.day,
        closedAt: t.closedAt.toISOString(),
        title: [dayLabel(t.day), `${pairLabel(t.symbol)} ${t.direction}`, model].filter(Boolean).join(" · "),
        href: `/trades/${t.id}`,
        r: t.r,
        breakevenR: t.breakevenR,
        setupContext: [setup && tagLabel(setup, model), t.window && rangeLabel(t.window)].filter(Boolean).join(" · ") || null,
        snapshot: saved ? {
          ...saved,
          discretionary: saved.discretionary || t.discretionary,
          verdict: t.ruleBreak ? "rule-break" : "ok",
          score: t.score ?? null,
          letter: t.letter ?? null,
        } : null,
        aPlus: t.letter === "A+",
        executionStars: t.executionStars,
        breakReason: t.ruleBreak ? breakReason(saved?.groups, dataset.riskChecks.get(t.id)) : null,
        mistakeTags: t.tags.filter((tag) => tag.category === mistakes?.id).map((tag) => tag.value),
      };
    }),
    mistakeDescriptions: Object.fromEntries(mistakes?.tags.flatMap((t) => t.description ? [[t.value, t.description]] : []) ?? []),
    mistakeDrillDownHref: ({ value, from, to }) => {
      const tag = mistakes?.tags.find((t) => t.value === value);
      return tag ? mistakeHref(tag.id, from, to) : null;
    },
    previousWatch: rules.find((r) => r.id === previous?.watch_rule_id) ?? null,
    reviewed,
  });
  const privacy = (await cookies()).get(REVIEW_PRIVACY)?.value === "1";
  const spotlight = await withEvidence(review.spotlight, privacy);
  return { kind: "ok", notes, partial: cutNote(week, dataset.capped ? (dataset.trades[0]?.day ?? null) : null, MAX_TRADES), review: { ...review, spotlight, excerptsHidden: privacy } };
}

export interface RuleToWatch {
  readonly text: string;
  readonly model: string;
  readonly line: string;
  readonly marks: readonly RuleMark[];
  readonly href: string;
}

/**
 * The Today card's "Rule to watch": the rule picked in last week's review (still an active rule), with
 * one mark per trade graded on it this week. Null with none picked; "unread" on a failed read
 * (the card says so and shows the rest).
 */
export async function loadRuleToWatch(pathname: string, today: string): Promise<RuleToWatch | "unread" | null> {
  try {
    const monday = mondayOf(today);
    const rows = await loadSavedRows();
    const last = rows.find((r) => r.week_start === addDays(monday, -7) && r.watch_rule_id);
    if (!last) return null;
    const rules = await loadReviewRules(pathname);
    const rule = rules.find((r) => r.id === last.watch_rule_id);
    if (!rule) return null;
    const dataset = await loadDataset(pathname, JOURNAL_SCOPE);
    const friday = addDays(monday, 4);
    const graded = dataset.trades.filter((t) => t.day >= monday && t.day <= friday).flatMap((t) => {
      const g = dataset.grades.get(t.id);
      return g ? [g] : [];
    });
    return { text: rule.text, model: rule.model, line: watchLine(watchProgress(rule.id, graded)), marks: ruleMarks(rule.id, graded), href: reviewHref(last.week_start) };
  } catch (e) {
    unstable_rethrow(e);
    return "unread";
  }
}

/**
 * From Friday to Sunday, this week's review while it isn't saved yet (the Today banner's link). Null
 * Monday to Thursday, once saved, or on a failed read.
 */
export async function loadReviewDue(today: string): Promise<{ readonly href: string } | null> {
  const monday = latestReviewWeek(today);
  if (monday !== mondayOf(today)) return null;
  try {
    const rows = await loadSavedRows();
    const row = rows.find((r) => r.week_start === monday);
    return row && (row.keep_line || row.stop_line || row.try_line || row.watch_rule_id) ? null : { href: reviewHref(monday) };
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}
