/**
 * The weekly review (audit P1-2, plan approved by Ikram 9 Dec 2026): one page per Mon–Fri week.
 * The left side is the week as it happened, read from the week's recap (`lib/reports/recaps.ts`) and
 * the Progress days; the right side is your answer: Keep, Stop, Try (one line each) and one rule to
 * watch next week. Nothing here decides a grade: every figure comes from stored snapshots.
 *
 * Pure: the lab and the app build the same view from their own data.
 */
import {
  DEFAULT_BREAKEVEN_R,
  disciplineDay,
  disciplineStreak,
  isDayKey,
  LINE_BREAK,
  processOutcome,
  RECURRING_MIN_TRADES,
  tradeResult,
  weekdayOf,
  type GradeSnapshot,
  type LetterGrade,
} from "@chartemis/core";
import { formatR, roundTo } from "@/lib/format";
import { resultIn, sectionIn, type GradedItem } from "@/lib/grading/figures";
import { letterOfSnapshot } from "@/lib/grading/view";
import type { RepAmount } from "@/lib/reports/figures";
import type { RepEdgeScanRow, RepRecap, RepRecapInsight } from "@/lib/reports/recaps";

/** Keep, Stop and Try are one line each, at most this many characters (as "for tomorrow", 0033). */
export const REVIEW_LINE_MAX = 280;

export type ReviewField = "keep" | "stop" | "try";
export const REVIEW_FIELDS: readonly { readonly id: ReviewField; readonly label: string; readonly hint: string }[] = [
  { id: "keep", label: "Keep", hint: "What worked, to keep doing" },
  { id: "stop", label: "Stop", hint: "What cost you, to stop" },
  { id: "try", label: "Try", hint: "One thing to try" },
];

/** A rule you can watch: an active Check or Hard rule on an active model. */
export interface ReviewRuleOption {
  readonly id: string;
  readonly text: string;
  readonly model: string;
}

/** A saved review (0035 `weekly_reviews` in the app; sample state in the lab). */
export interface SavedReview {
  readonly keep: string;
  readonly stop: string;
  readonly try: string;
  readonly watchRuleId: string | null;
  /** When it was last saved, as shown ("Mon 16 Nov, 07:02"). */
  readonly savedLabel: string;
  readonly rev: number;
}

/** What the form sends. */
export interface ReviewDraft {
  readonly keep: string;
  readonly stop: string;
  readonly try: string;
  readonly watchRuleId: string | null;
}

/** A Progress day, as much as the review reads. */
export interface ReviewDay {
  readonly date: string;
  readonly weekday: boolean;
  readonly journaled: boolean;
  readonly traded: boolean;
  readonly isToday: boolean;
  readonly score: { readonly perfect: boolean | null };
}

export interface ReviewSuggestion {
  readonly ruleId: string;
  readonly text: string;
  readonly model: string;
  /** Why it is suggested, in plain words. */
  readonly reason: string;
}

/** One weekday of the week strip. */
export interface ReviewDayTile {
  readonly date: string;
  /** "Mon". */
  readonly weekday: string;
  /** Day of the month. */
  readonly dom: number;
  readonly trades: number;
  /** Summed net R of the day's closed trades; null with none (or none with an R). */
  readonly r: number | null;
  /** Decided on the summed R with the ±0.1R band (Q46); null with no R. */
  readonly result: "win" | "loss" | "breakeven" | null;
  /** Null when your journal couldn't be read. */
  readonly journaled: boolean | null;
  /** Kept the discipline streak going (true), broke it (false), or neither (null). */
  readonly disciplined: boolean | null;
}

/** A rule's result on each graded trade, in trade order. */
export type RuleMark = "met" | "missed";

export interface ReviewMissedRule extends RepEdgeScanRow {
  readonly marks: readonly RuleMark[];
}

/** One chip of the week picker. */
export interface ReviewWeekChip {
  readonly monday: string;
  /** "2 Nov". */
  readonly label: string;
  readonly reviewed: boolean;
  readonly current: boolean;
  readonly href: string;
}

/** Lightweight evidence metadata for a spotlight trade (W3 A: links + 1-line note excerpt + screenshot count). */
export interface ReviewTradeEvidence {
  readonly hasNote: boolean;
  readonly noteExcerpt?: string | null;
  readonly screenshotCount: number;
}

/** Live analytics already has the stored grade mark and the snapshot fields used for selection. */
type SpotlightGrade = GradeSnapshot | (GradedItem["snapshot"] & Pick<GradeSnapshot, "verdict"> & {
  readonly score: Pick<GradeSnapshot["score"], "passed" | "total"> | null;
  readonly letter: LetterGrade | null;
});

/** Trade + stored grade snapshot passed into `pickWeeklyExamples` (shared by lab and live callers). */
export interface ReviewSpotlightTradeInput {
  readonly id: string;
  /** Close day key (`YYYY-MM-DD` in your zone). */
  readonly day: string;
  /** Sortable close timestamp or wall-time key (e.g. ISO string or `YYYY-MM-DDTHH:MM`). */
  readonly closedAt: string;
  /** "9 Nov · EUR/USD short · SLQ". */
  readonly title: string;
  /** Trade page href ("/trades/[id]" in live, "/lab/trade/[slug]" in lab). */
  readonly href: string;
  /** Optional explicit tab href overrides (defaults to `${href}?tab=strategy|notes|attachments`). */
  readonly strategyHref?: string;
  readonly notesHref?: string;
  readonly attachmentsHref?: string;
  /** Net R after costs; null when the trade has no usable stop / no R (non-negotiable 2). */
  readonly r: number | null;
  readonly breakevenR?: number;
  /** Quiet setup context line for disciplined losses (e.g., "London sweep Asia · 8–9am"). */
  readonly setupContext?: string | null;
  /** Stored grade snapshot (never recomputed, non-negotiable 3); null if ungraded. */
  readonly snapshot: SpotlightGrade | null;
  /** Whether the stored grade earns A+ (Q17, Q80 — unresolved data flag withholds A+). */
  readonly aPlus?: boolean;
  /** Optional 1–5 subjective execution rating (moonlight stars, never alters verdict or Discipline). */
  readonly executionStars?: number | null;
  /** Exact stored break reason ("Hard rule missed: ..." or failed section names). */
  readonly breakReason?: string | null;
  /** Mistakes tag values on this trade. */
  readonly mistakeTags?: readonly string[];
  /** Optional evidence metadata for 1-click links and note excerpt. */
  readonly evidence?: ReviewTradeEvidence;
}

/** A concrete trade selected for the `Trades to look at` spotlight. */
export interface ReviewSpotlightTrade {
  readonly id: string;
  readonly title: string;
  readonly href: string;
  readonly strategyHref: string;
  readonly notesHref: string;
  readonly attachmentsHref: string;
  readonly r: number | null;
  readonly score: { readonly passed: number; readonly total: number } | null;
  readonly letter: LetterGrade | null;
  readonly aPlus: boolean;
  /** True only when verdict === "ok" and every applicable section/rule was met (C03). */
  readonly allKept: boolean;
  readonly executionStars: number | null;
  readonly breakReason: string | null;
  readonly setupContext: string | null;
  readonly evidence: {
    readonly hasNote: boolean;
    readonly noteExcerpt: string | null;
    readonly screenshotCount: number;
  };
  readonly evidenceUnavailable?: boolean;
}

/** Slot 3: recurring mistake with C05 dual figures and W2 B 4-week fallback. */
export interface ReviewSpotlightRecurringMistake {
  readonly value: string;
  readonly description: string | null;
  /** "week" = >= 2 this Mon–Fri week; "4-weeks" = W2 B fallback (>= 1 this week, >= 2 in trailing 4 Mon–Fri weeks). */
  readonly window: "week" | "4-weeks";
  readonly windowFrom: string;
  readonly windowTo: string;
  /** Occurrences in the current Mon–Fri week (always >= 1). */
  readonly thisWeekTrades: number;
  /** Occurrences in the active window (current week or trailing 4 Mon–Fri weeks; always >= 2). */
  readonly trades: number;
  /** Tagged trades in the active window with a usable R (missing-R trades excluded from net/cost math). */
  readonly withR: number;
  /** Summed actual net R across `withR` tagged trades in the active window; null when `withR === 0`. */
  readonly netR: number | null;
  /** Clean graded non-discretionary trades with R in the same active window. */
  readonly cleanTrades: number;
  /** Mean net R of clean trades in the active window; null when `cleanTrades === 0`. */
  readonly cleanAvgR: number | null;
  /** Comparative cost = netR - (withR * cleanAvgR); null when `withR === 0` or `cleanAvgR === null`. */
  readonly costR: number | null;
  /** Representative trade from the current week (prefers a trade not already shown in Slot 1/2). */
  readonly trade: ReviewSpotlightTrade;
  /** True when every current-week trade with this tag is already shown in Slot 1 or Slot 2. */
  readonly alreadyShownAbove: boolean;
  /** Filtered trades drill-down link for the active window + tag. */
  readonly drillDownHref: string | null;
}

/** Deterministic max-3 behavioural spotlight (absent categories are null and skipped in the UI). */
export interface ReviewSpotlight {
  readonly profitableRuleBreak: { readonly trade: ReviewSpotlightTrade; readonly count: number } | null;
  readonly disciplinedLoss: { readonly trade: ReviewSpotlightTrade; readonly count: number } | null;
  readonly recurringMistake: ReviewSpotlightRecurringMistake | null;
}

export interface ReviewMissedTradeLink {
  readonly id: string;
  readonly title: string;
  readonly href: string;
}

/** One figure this week and the week before. */
export interface WeekPair {
  readonly now: number;
  readonly before: number;
}

/** What changed since the week before (design plan step 6): each part null when either week has no figure for it. */
export interface WeekChange {
  /** Closed trades in each week, so a swing on a few trades reads as one. */
  readonly trades: WeekPair;
  readonly netR: WeekPair | null;
  readonly discipline: WeekPair | null;
  /** The rule you watched this week: how often it was kept, this week and the week before. */
  readonly watched: { readonly now: { readonly kept: number; readonly decided: number }; readonly before: { readonly kept: number; readonly decided: number } } | null;
}

export interface RepWeekReview {
  /** The week's Monday, `YYYY-MM-DD`. */
  readonly monday: string;
  /** "Week of 9 Nov". */
  readonly label: string;
  /** "9–13 Nov 2026". */
  readonly rangeLabel: string;
  /** Optional sample-data badge text for explicitly labelled lab sample routes. */
  readonly sampleNote: string | null;
  readonly prevHref: string | null;
  readonly nextHref: string | null;
  readonly figures: {
    readonly trades: number;
    /** Null with no trades. */
    readonly net: RepAmount | null;
    readonly discipline: { readonly score: number | null; readonly graded: number };
    readonly ruleBreaks: number;
    /** False when your journal couldn't be read: the three figures below mean nothing then. */
    readonly journalRead: boolean;
    /** Mon–Fri days closed in your journal. */
    readonly journaled: number;
    /** Mon–Fri days that kept the discipline streak going (journaled, every rule kept). */
    readonly disciplined: number;
    /** The discipline streak as the week ended (Friday), and the best before then. */
    readonly streak: { readonly current: number; readonly best: number };
  };
  /** Closed trades in the week not yet graded (prompts without blocking review). */
  readonly ungradedCount: number;
  /** Where "Grade remaining" links when `ungradedCount > 0`. */
  readonly gradeHref: string | null;
  /** Closed trades in the week with no usable R (left out of R figures, non-negotiable 2). */
  readonly tradesWithoutR: number;
  /** Graded discretionary trades this week, counted apart (Q140). */
  readonly discretionaryCount: number;
  /** Monday to Friday, each tinted by its result (the calendar's rule). */
  readonly days: readonly ReviewDayTile[];
  /** Cumulative net R after each trade with an R, in close order (the hunt line); empty with none. */
  readonly curve: readonly { readonly label: string; readonly r: number; readonly cumulative: number }[];
  /** This week against the week before; null when either has no trades, or the week before is older than your data. */
  readonly change: WeekChange | null;
  /** The week's results as the weekly recap gave them (design plan step 6); null on a week with no trades. */
  readonly results: Pick<RepRecap, "byModel" | "bySetup"> & Pick<RepRecap["stats"], "winRatePct" | "profitFactor" | "expectancyR" | "expectancyTrades"> | null;
  /** The week's insights, counted, most frequent first; without Perfect day, which the day tiles and Daily checks met already count (and only on journaled days). */
  readonly insights: readonly RepRecapInsight[];
  /** Focused behavioural spotlight (max 3 deduplicated slots; absent categories omitted). */
  readonly spotlight: ReviewSpotlight;
  /** The server omitted note text while the browser was in privacy mode. */
  readonly excerptsHidden?: boolean;
  /** The rules missed this week that cost R, costliest first, each with its marks per trade. */
  readonly missedRules: readonly ReviewMissedRule[];
  /** Missed rules that cost nothing or did better when missed (luck, not a gain), shown apart. */
  readonly missedNoCost: readonly ReviewMissedRule[];
  /** Last week's rule to watch and how it went this week; null when none was picked. */
  readonly lastWatch: {
    readonly rule: ReviewRuleOption;
    readonly marks: readonly RuleMark[];
    readonly kept: number;
    readonly decided: number;
    readonly missedTrades: readonly ReviewMissedTradeLink[];
  } | null;
  /** The weeks around this one, newest first, for the picker. */
  readonly weeks: readonly ReviewWeekChip[];
  /** Graded rule-following trades this week (discretionary left out, Q140). */
  readonly graded: number;
  readonly recurringMistakes: RepRecap["recurringMistakes"];
  readonly fixFirst: RepRecap["fixFirst"] | null;
  readonly mistakeDescriptions: RepRecap["mistakeDescriptions"];
  readonly ruleBreaks: RepRecap["ruleBreaks"]["trades"];
  readonly suggestion: ReviewSuggestion | null;
  readonly rules: readonly ReviewRuleOption[];
  readonly saved: SavedReview | null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const utc = (key: string) => new Date(`${key}T00:00:00Z`);
const keyOf = (d: Date) => d.toISOString().slice(0, 10);

/** The day `n` days after a day key. */
export const addDays = (key: string, n: number) => keyOf(new Date(utc(key).getTime() + n * 86_400_000));

/** The Monday of the week a day falls in (weeks start Monday). */
export function mondayOf(key: string): string {
  const d = utc(key);
  return addDays(key, -((d.getUTCDay() + 6) % 7));
}

/** A Monday key, or null for anything else (a bad link). */
export function parseMonday(s: string): string | null {
  return isDayKey(s) && utc(s).getUTCDay() === 1 ? s : null;
}

/**
 * The latest week you can review on `today`: the week just ended, or this week from Friday (the
 * week's trading is done once Friday's session is). Saturday and Sunday review the week just gone.
 */
export function latestReviewWeek(today: string): string {
  const dow = utc(today).getUTCDay(); // 0 Sun … 6 Sat
  const monday = mondayOf(today);
  return dow === 5 || dow === 6 || dow === 0 ? monday : addDays(monday, -7);
}

/** "Week of 9 Nov" and "9–13 Nov 2026" (or "30 Nov – 4 Dec 2026" across a month). */
export function weekLabels(monday: string): { label: string; rangeLabel: string } {
  const a = utc(monday);
  const b = utc(addDays(monday, 4));
  const am = MONTHS[a.getUTCMonth()]!;
  const bm = MONTHS[b.getUTCMonth()]!;
  const range =
    a.getUTCMonth() === b.getUTCMonth()
      ? `${a.getUTCDate()}–${b.getUTCDate()} ${bm} ${b.getUTCFullYear()}`
      : a.getUTCFullYear() === b.getUTCFullYear()
        ? `${a.getUTCDate()} ${am} – ${b.getUTCDate()} ${bm} ${b.getUTCFullYear()}`
        : `${a.getUTCDate()} ${am} ${a.getUTCFullYear()} – ${b.getUTCDate()} ${bm} ${b.getUTCFullYear()}`;
  return { label: `Week of ${a.getUTCDate()} ${am}`, rangeLabel: range };
}

// One R formatter (premium plan PR 1): rounds half away from zero, and a figure that rounds to zero has no sign.
const fmtR = (r: number) => formatR(r);

/**
 * The rule to suggest watching: the one that cost you most this week (rule cost below −0.005R, so
 * one that shows as a cost), else the one you missed most (no cost could be measured: nothing kept
 * it, or missing it didn't cost R). Only a rule you can still watch (active) is suggested. Null
 * when you missed nothing.
 */
export function suggestWatchRule(missed: readonly RepEdgeScanRow[], options: readonly ReviewRuleOption[]): ReviewSuggestion | null {
  const byId = new Map(options.map((o) => [o.id, o]));
  const live = missed.filter((r) => byId.has(r.id) && r.missed > 0);
  const costly = live.filter((r) => r.costR !== null && r.costR < -0.005).sort((a, b) => a.costR! - b.costR! || b.missed - a.missed)[0];
  const counts = (r: RepEdgeScanRow) => `missed ${r.missed}, kept ${Math.max(0, r.applied - r.missed)}`;
  if (costly) {
    const o = byId.get(costly.id)!;
    return { ruleId: o.id, text: o.text, model: o.model, reason: `Cost you ${fmtR(costly.costR!)} this week (${counts(costly)}).` };
  }
  const most = [...live].sort((a, b) => b.missed - a.missed || b.applied - a.applied)[0];
  if (!most) return null;
  const o = byId.get(most.id)!;
  return { ruleId: o.id, text: o.text, model: o.model, reason: `Your most missed rule this week (${counts(most)}).` };
}

/** How the rule to watch is going: kept ÷ decided over graded rule-following trades (discretionary left out, Q140). */
export function watchProgress(ruleId: string, graded: readonly GradedItem[]): { kept: number; decided: number } {
  let kept = 0;
  let decided = 0;
  for (const g of graded) {
    if (g.snapshot.discretionary) continue;
    const r = resultIn(g.snapshot, ruleId);
    if (r === "met") kept++;
    if (r === "met" || r === "missed") decided++;
  }
  return { kept, decided };
}

/** The Today card's line for the rule to watch: "Kept 2 of 3 this week", or "Not graded yet this week". */
export const watchLine = (p: { kept: number; decided: number }) => (p.decided ? `Kept ${p.kept} of ${p.decided} this week` : "Not graded yet this week");

/** A draft's problems, one per field, in the words the form and 0035 use. */
export function reviewProblems(d: ReviewDraft, ruleIds: ReadonlySet<string>): Partial<Record<ReviewField | "watch", string>> {
  const out: Partial<Record<ReviewField | "watch", string>> = {};
  for (const f of REVIEW_FIELDS) {
    const v = d[f.id];
    if (LINE_BREAK.test(v)) out[f.id] = `${f.label} is one line.`;
    else if ([...v.trim()].length > REVIEW_LINE_MAX) out[f.id] = `${f.label} is at most ${REVIEW_LINE_MAX} characters.`;
  }
  if (d.watchRuleId !== null && !ruleIds.has(d.watchRuleId)) out.watch = "Pick one of your active rules.";
  return out;
}

/** Nothing written and no rule picked: there is nothing to save. */
export const isEmptyDraft = (d: ReviewDraft) => !d.keep.trim() && !d.stop.trim() && !d.try.trim() && d.watchRuleId === null;

/** The rule's result on each graded rule-following trade, in order (discretionary left out, Q140). */
export function ruleMarks(ruleId: string, graded: readonly GradedItem[]): RuleMark[] {
  const out: RuleMark[] = [];
  for (const g of graded) {
    if (g.snapshot.discretionary) continue;
    const r = resultIn(g.snapshot, ruleId);
    if (r === "met" || r === "missed") out.push(r);
  }
  return out;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;
const BREAKEVEN_R = DEFAULT_BREAKEVEN_R;

const hasHardRuleMissed = (s: SpotlightGrade) => s.groups.some((g) => g.rules.some((r) => r.kind === "hard" && r.result === "missed"));
const isAllKept = (s: SpotlightGrade) => s.verdict === "ok" && s.score !== null && s.score.total > 0 && s.score.passed === s.score.total;
const tabHref = (base: string, tab: string) => `${base}${base.includes("?") ? "&" : "?"}tab=${tab}`;
const compareDesc = (a: string, b: string) => (a === b ? 0 : a < b ? 1 : -1);

function snapshotBreakReason(s: SpotlightGrade): string | null {
  if (s.verdict !== "rule-break") return null;
  for (const g of s.groups) {
    for (const r of g.rules) {
      if (r.kind === "hard" && r.result === "missed") return `Hard rule missed: ${r.text}`;
    }
  }
  const failed = s.groups.filter((g) => sectionIn(s, g.id) === "failed").map((g) => g.title);
  return failed.length ? `${failed.join(", ")} failed` : "Rule break";
}

function toSpotlightTrade(t: ReviewSpotlightTradeInput): ReviewSpotlightTrade {
  const s = t.snapshot;
  const allKept = s !== null && isAllKept(s);
  const aPlus = s !== null && (t.aPlus ?? allKept) && t.r !== null;
  const letter = s ? ("letter" in s ? s.letter : letterOfSnapshot(s, aPlus, t.r === null)) : null;
  const score = s?.score && s.score.total > 0 ? { passed: s.score.passed, total: s.score.total } : null;
  const excerpt = t.evidence?.noteExcerpt?.trim() || null;
  return {
    id: t.id,
    title: t.title,
    href: t.href,
    strategyHref: t.strategyHref ?? tabHref(t.href, "strategy"),
    notesHref: t.notesHref ?? tabHref(t.href, "notes"),
    attachmentsHref: t.attachmentsHref ?? tabHref(t.href, "attachments"),
    r: t.r,
    score,
    letter,
    aPlus,
    allKept,
    executionStars: t.executionStars ?? null,
    breakReason: t.breakReason !== undefined ? t.breakReason : s ? snapshotBreakReason(s) : null,
    setupContext: t.setupContext ?? null,
    evidence: {
      hasNote: t.evidence?.hasNote ?? Boolean(excerpt),
      noteExcerpt: excerpt,
      screenshotCount: Math.max(0, t.evidence?.screenshotCount ?? 0),
    },
  };
}

export interface PickWeeklyExamplesOptions {
  /** The week's Monday (`YYYY-MM-DD`). */
  readonly monday: string;
  /** Default breakeven band in R when a trade doesn't carry its own (default ±0.1R). */
  readonly breakevenR?: number;
  /** Descriptions for Mistakes tag chips. */
  readonly mistakeDescriptions?: Readonly<Record<string, string>>;
  /** Optional builder for the recurring mistake drill-down link. */
  readonly mistakeDrillDownHref?: (args: { readonly value: string; readonly from: string; readonly to: string; readonly window: "week" | "4-weeks" }) => string | null;
}

/**
 * Deterministic selection of up to 3 concrete trades for the weekly behavioural spotlight (`#172`,
 * confirmed decisions W1 A · W2 B · W3 A):
 * 1. Profitable rule break (`lucky-win`): highest net R, then latest close.
 * 2. Disciplined loss (`good-loss`): full adherence (`allKept`) before threshold passes (`C03`), then largest |net R|, then latest close.
 * 3. Recurring mistake: primary = >= 2 graded non-discretionary trades in the current Mon–Fri week;
 *    fallback (`W2 B`) = if none qualifies in-week, >= 1 trade this week AND >= 2 trades across the
 *    trailing 4 Mon–Fri weeks (`[monday - 21d, friday]`). Missing-R trades count toward occurrences
 *    but are excluded from net R, comparative cost, and clean baseline (`non-negotiable 2`).
 *
 * Pure and snapshot-only: never recomputes historical grades (`non-negotiable 3`).
 */
export function pickWeeklyExamples(trades: readonly ReviewSpotlightTradeInput[], options: PickWeeklyExamplesOptions): ReviewSpotlight {
  const friday = addDays(options.monday, 4);
  const fourWeekFrom = addDays(options.monday, -21);
  const defaultBe = options.breakevenR ?? BREAKEVEN_R;
  const isEligible = (t: ReviewSpotlightTradeInput) => t.snapshot !== null && !t.snapshot.discretionary && t.snapshot.verdict !== "open";
  const inMonFriRange = (from: string, to: string) => (t: ReviewSpotlightTradeInput) => t.day >= from && t.day <= to && weekdayOf(t.day) <= 4;

  const thisWeek = trades.filter((t) => inMonFriRange(options.monday, friday)(t) && isEligible(t));
  const fourWeeks = trades.filter((t) => inMonFriRange(fourWeekFrom, friday)(t) && isEligible(t));

  const outcomeOf = (t: ReviewSpotlightTradeInput) => {
    const s = t.snapshot!;
    const kept = s.verdict === "rule-break" ? false : s.verdict === "ok" ? true : null;
    return processOutcome(kept, tradeResult(t.r, t.breakevenR ?? defaultBe));
  };

  // Slot 1: Profitable rule break (lucky-win) — highest net R, then latest close.
  const luckyWins = thisWeek
    .filter((t) => t.r !== null && outcomeOf(t) === "lucky-win")
    .sort((a, b) => b.r! - a.r! || compareDesc(a.closedAt, b.closedAt));
  const profitableRuleBreak = luckyWins.length ? { trade: toSpotlightTrade(luckyWins[0]!), count: luckyWins.length } : null;

  // Slot 2: Disciplined loss (good-loss) — allKept first (C03), then largest |net R|, then latest close.
  const goodLosses = thisWeek
    .filter((t) => t.r !== null && outcomeOf(t) === "good-loss")
    .sort((a, b) => Number(isAllKept(b.snapshot!)) - Number(isAllKept(a.snapshot!)) || Math.abs(b.r!) - Math.abs(a.r!) || compareDesc(a.closedAt, b.closedAt));
  const disciplinedLoss = goodLosses.length ? { trade: toSpotlightTrade(goodLosses[0]!), count: goodLosses.length } : null;

  const usedIds = new Set<string>([
    ...(profitableRuleBreak ? [profitableRuleBreak.trade.id] : []),
    ...(disciplinedLoss ? [disciplinedLoss.trade.id] : []),
  ]);

  // Slot 3: Recurring mistake — primary in-week (>= 2), else W2 B 4-week fallback (>= 1 this week, >= 2 in 4 Mon–Fri weeks).
  const pickMistake = (pool: readonly ReviewSpotlightTradeInput[], window: "week" | "4-weeks", windowFrom: string): ReviewSpotlightRecurringMistake | null => {
    const weekTags = [...new Set(thisWeek.flatMap((t) => t.mistakeTags ?? []))];
    if (!weekTags.length) return null;
    const clean = pool.filter((t) => t.r !== null && t.snapshot!.verdict !== "rule-break" && !hasHardRuleMissed(t.snapshot!) && (t.mistakeTags?.length ?? 0) === 0);
    const cleanTrades = clean.length;
    const cleanAvgR = cleanTrades ? clean.reduce((sum, t) => sum + t.r!, 0) / cleanTrades : null;

    const candidates = weekTags
      .map((value) => {
        const inWindow = pool.filter((t) => (t.mistakeTags ?? []).includes(value));
        const inWeek = thisWeek.filter((t) => (t.mistakeTags ?? []).includes(value));
        if (inWindow.length < RECURRING_MIN_TRADES || inWeek.length < 1) return null;
        const withRTrades = inWindow.filter((t) => t.r !== null);
        const withR = withRTrades.length;
        const netR = withR ? withRTrades.reduce((sum, t) => sum + t.r!, 0) : null;
        const rawCost = withR && cleanAvgR !== null ? netR! - cleanAvgR * withR : null;
        const costR = rawCost === null ? null : Math.abs(rawCost) < 1e-9 ? 0 : rawCost;
        return { value, inWeek, trades: inWindow.length, thisWeekTrades: inWeek.length, withR, netR, costR };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null)
      .sort((a, b) => b.trades - a.trades || (a.costR ?? Infinity) - (b.costR ?? Infinity) || (a.netR ?? Infinity) - (b.netR ?? Infinity) || a.value.localeCompare(b.value));

    const winner = candidates[0];
    if (!winner) return null;

    // Prefer a this-week representative trade not already displayed in Slot 1 or Slot 2; lowest net R (non-null preferred), then latest close.
    const unused = winner.inWeek.filter((t) => !usedIds.has(t.id));
    const alreadyShownAbove = unused.length === 0;
    const repPool = alreadyShownAbove ? winner.inWeek : unused;
    const rep = [...repPool].sort((a, b) => {
      if (a.r === null && b.r !== null) return 1;
      if (a.r !== null && b.r === null) return -1;
      if (a.r !== null && b.r !== null && a.r !== b.r) return a.r - b.r;
      return compareDesc(a.closedAt, b.closedAt);
    })[0]!;

    return {
      value: winner.value,
      description: options.mistakeDescriptions?.[winner.value] ?? null,
      window,
      windowFrom,
      windowTo: friday,
      thisWeekTrades: winner.thisWeekTrades,
      trades: winner.trades,
      withR: winner.withR,
      netR: winner.netR,
      cleanTrades,
      cleanAvgR,
      costR: winner.costR,
      trade: toSpotlightTrade(rep),
      alreadyShownAbove,
      drillDownHref: options.mistakeDrillDownHref ? options.mistakeDrillDownHref({ value: winner.value, from: windowFrom, to: friday, window }) : null,
    };
  };

  const recurringMistake = pickMistake(thisWeek, "week", options.monday) ?? pickMistake(fourWeeks, "4-weeks", fourWeekFrom);
  return { profitableRuleBreak, disciplinedLoss, recurringMistake };
}

export interface WeekReviewInput {
  readonly monday: string;
  /** The week's recap; null on a week with no trades. */
  readonly recap: RepRecap | null;
  /** The week before, for the change line; null (or left out) when it wasn't read whole. */
  readonly before?: { readonly recap: RepRecap | null; readonly graded: readonly GradedItem[] } | null;
  /** Progress days (any range); the week's Mon–Fri and the days before it are read. */
  /** Null when your journal couldn't be read: its marks and figures are then left out, never 0. */
  readonly days: readonly ReviewDay[] | null;
  readonly rules: readonly ReviewRuleOption[];
  readonly saved: SavedReview | null;
  /** The newest week you can review (`latestReviewWeek`); no Next link past it. */
  readonly latest: string;
  /** The oldest week with anything to review (your first trade or journal day); no Previous link before it. */
  readonly earliest: string | null;
  readonly hrefOf: (monday: string) => string;
  /** The week's closed trades in close order: the day they closed (your zone) and their net R (null = no R). */
  readonly trades: readonly { readonly day: string; readonly r: number | null }[];
  /** The week's graded trades in close order (snapshots). */
  readonly graded: readonly GradedItem[];
  /** The rule picked in the previous week's review, if any and still active. */
  readonly previousWatch: ReviewRuleOption | null;
  /** Mondays you have reviewed (for the picker's marks). */
  readonly reviewed: ReadonlySet<string>;
  /** How many weeks the picker shows, ending at the newest. */
  readonly pickerWeeks?: number;
  /** Optional closed trades (current week + trailing 4 Mon–Fri weeks for W2 B fallback) for `Trades to look at` and missed-watch links. */
  readonly spotlightTrades?: readonly ReviewSpotlightTradeInput[];
  /** Optional breakeven band in R for spotlight classification (default ±0.1R). */
  readonly breakevenR?: number;
  /** Optional explicit mistake descriptions map (merged with recap's descriptions for 4-week fallback tags). */
  readonly mistakeDescriptions?: Readonly<Record<string, string>>;
  /** Optional drill-down link builder for Slot 3 recurring mistake. */
  readonly mistakeDrillDownHref?: PickWeeklyExamplesOptions["mistakeDrillDownHref"];
  /** Optional link for "Grade remaining" when trades in the week are not yet graded. */
  readonly gradeHref?: string | null;
  /** Optional explicit ungraded count override (defaults to `max(0, trades.length - graded.length)`). */
  readonly ungradedCount?: number;
  /** Optional sample-data badge label for lab sample routes. */
  readonly sampleNote?: string | null;
}

/** The change line's parts in words, for the page and Copy summary alike. */
export function changeParts(c: WeekChange): readonly { readonly name: string; readonly change: string; readonly was: string }[] {
  const by = (d: number, said: string) => (Math.abs(d) < 1e-9 ? "the same" : `${d > 0 ? "up" : "down"} ${said}`);
  const netBy = c.netR ? roundTo(roundTo(c.netR.now, 2) - roundTo(c.netR.before, 2), 2) : 0; // from the figures as shown, so the line always adds up
  const scoreBy = c.discipline ? Math.round(c.discipline.now) - Math.round(c.discipline.before) : 0;
  return [
    c.netR ? { name: "Net", change: by(netBy, `${Math.abs(netBy).toFixed(2)}R`), was: formatR(c.netR.before) } : null,
    c.discipline ? { name: "Discipline score", change: by(scoreBy, `${Math.abs(scoreBy)}`), was: `${Math.round(c.discipline.before)}` } : null,
    c.watched ? { name: "Rule you watched", change: `kept ${c.watched.now.kept} of ${c.watched.now.decided}`, was: `${c.watched.before.kept} of ${c.watched.before.decided}` } : null,
  ].filter((x) => x !== null);
}

function weekChange(i: WeekReviewInput): WeekChange | null {
  const now = i.recap;
  const before = i.before?.recap ?? null;
  if (!now?.stats.trades || !before?.stats.trades) return null;
  const pair = (a: number | null, b: number | null): WeekPair | null => (a === null || b === null ? null : { now: a, before: b });
  const kept = (graded: readonly GradedItem[]) => {
    const marks = i.previousWatch ? ruleMarks(i.previousWatch.id, graded) : [];
    return { kept: marks.filter((m) => m === "met").length, decided: marks.length };
  };
  const watched = { now: kept(i.graded), before: kept(i.before!.graded) };
  return {
    trades: { now: now.stats.trades, before: before.stats.trades },
    netR: pair(now.stats.net.r, before.stats.net.r),
    discipline: pair(now.discipline.score, before.discipline.score),
    watched: watched.now.decided && watched.before.decided ? watched : null,
  };
}

export function weekReview(i: WeekReviewInput): RepWeekReview {
  const friday = addDays(i.monday, 4);
  const read = i.days ?? [];
  const week = read.filter((d) => d.weekday && d.date >= i.monday && d.date <= friday);
  const upToFriday = read.filter((d) => d.weekday && d.date <= friday).sort((a, b) => (a.date < b.date ? -1 : 1));
  const asDiscipline = (d: ReviewDay) => ({ open: d.isToday, perfect: d.score.perfect, journaled: d.journaled, traded: d.traded });
  const r = i.recap;
  const scanRows = r?.edgeScan?.rows ?? [];
  const withMarks = scanRows.map((row) => ({ ...row, marks: ruleMarks(row.id, i.graded) }));
  const costs = (row: RepEdgeScanRow) => row.costR !== null && row.costR < -0.005;
  const missedRules = withMarks.filter(costs);
  const days: ReviewDayTile[] = WEEKDAYS.map((weekday, n) => {
    const date = addDays(i.monday, n);
    const own = i.trades.filter((t) => t.day === date);
    const rs = own.flatMap((t) => (t.r === null ? [] : [t.r]));
    const dayR = rs.length ? rs.reduce((a, b) => a + b, 0) : null;
    const pd = week.find((d) => d.date === date);
    return {
      date,
      weekday,
      dom: utc(date).getUTCDate(),
      trades: own.length,
      r: dayR,
      result: dayR === null ? null : Math.abs(dayR) <= BREAKEVEN_R + 1e-9 ? "breakeven" : dayR > 0 ? "win" : "loss",
      journaled: i.days ? (pd?.journaled ?? false) : null,
      disciplined: pd ? disciplineDay(asDiscipline(pd)) : null,
    };
  });
  let run = 0;
  const curve = i.trades.flatMap((t, n) => {
    if (t.r === null) return [];
    run += t.r;
    return [{ label: `#${n + 1} ${WEEKDAYS[(utc(t.day).getUTCDay() + 6) % 7] ?? ""}`.trim(), r: t.r, cumulative: run }];
  });
  const lastMarks = i.previousWatch ? ruleMarks(i.previousWatch.id, i.graded) : [];
  const lastWatchMissedTrades: ReviewMissedTradeLink[] =
    i.previousWatch && i.spotlightTrades
      ? i.spotlightTrades
          .filter(
            (t) =>
              t.day >= i.monday &&
              t.day <= friday &&
              t.snapshot !== null &&
              !t.snapshot.discretionary &&
              resultIn(t.snapshot, i.previousWatch!.id) === "missed",
          )
          .map((t) => ({ id: t.id, title: t.title, href: t.strategyHref ?? tabHref(t.href, "strategy") }))
      : [];
  const mistakeDescriptions = { ...(r?.mistakeDescriptions ?? {}), ...(i.mistakeDescriptions ?? {}) };
  const spotlight: ReviewSpotlight = i.spotlightTrades
    ? pickWeeklyExamples(i.spotlightTrades, {
        monday: i.monday,
        breakevenR: i.breakevenR,
        mistakeDescriptions,
        mistakeDrillDownHref: i.mistakeDrillDownHref,
      })
    : { profitableRuleBreak: null, disciplinedLoss: null, recurringMistake: null };

  const newest = i.latest;
  const count = i.pickerWeeks ?? 8;
  const weeks: ReviewWeekChip[] = [];
  for (let k = 0; k < count; k++) {
    const m = addDays(newest, -7 * k);
    if (i.earliest !== null && m < mondayOf(i.earliest)) break;
    const a = utc(m);
    weeks.push({ monday: m, label: `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]}`, reviewed: i.reviewed.has(m), current: m === i.monday, href: i.hrefOf(m) });
  }
  const prev = addDays(i.monday, -7);
  const next = addDays(i.monday, 7);
  const totalTrades = r?.stats.trades ?? i.trades.length;
  const ungradedCount = i.ungradedCount ?? Math.max(0, totalTrades - i.graded.length);
  const tradesWithoutR = i.trades.filter((t) => t.r === null).length;
  const discretionaryCount = i.graded.filter((g) => g.snapshot.discretionary).length;
  return {
    monday: i.monday,
    ...weekLabels(i.monday),
    sampleNote: i.sampleNote ?? null,
    prevHref: i.earliest !== null && prev >= mondayOf(i.earliest) ? i.hrefOf(prev) : null,
    nextHref: next <= i.latest ? i.hrefOf(next) : null,
    figures: {
      trades: totalTrades,
      net: r && r.stats.trades ? r.stats.net : null,
      discipline: r?.discipline ?? { score: null, graded: 0 },
      ruleBreaks: r?.ruleBreaks.trades.length ?? 0,
      journalRead: i.days !== null,
      journaled: week.filter((d) => d.journaled).length,
      disciplined: week.filter((d) => disciplineDay(asDiscipline(d)) === true).length,
      streak: disciplineStreak(upToFriday.map(asDiscipline)),
    },
    ungradedCount,
    gradeHref: i.gradeHref ?? null,
    tradesWithoutR,
    discretionaryCount,
    days,
    curve,
    change: weekChange(i),
    results: r?.stats.trades
      ? { winRatePct: r.stats.winRatePct, profitFactor: r.stats.profitFactor, expectancyR: r.stats.expectancyR, expectancyTrades: r.stats.expectancyTrades, byModel: r.byModel, bySetup: r.bySetup }
      : null,
    insights: r?.insights.filter((x) => x.key !== "perfect-day") ?? [],
    spotlight,
    missedRules,
    missedNoCost: withMarks.filter((row) => !costs(row)),
    lastWatch: i.previousWatch
      ? {
          rule: i.previousWatch,
          marks: lastMarks,
          kept: lastMarks.filter((m) => m === "met").length,
          decided: lastMarks.length,
          missedTrades: lastWatchMissedTrades,
        }
      : null,
    weeks,
    graded: r?.edgeScan?.graded ?? 0,
    recurringMistakes: r?.recurringMistakes ?? [],
    fixFirst: r && r.stats.trades ? r.fixFirst : null,
    mistakeDescriptions,
    ruleBreaks: r?.ruleBreaks.trades ?? [],
    suggestion: suggestWatchRule(scanRows, i.rules),
    rules: i.rules,
    saved: i.saved,
  };
}
