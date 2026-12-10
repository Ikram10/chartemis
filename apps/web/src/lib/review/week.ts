/**
 * The weekly review (audit P1-2, plan approved by Ikram 9 Dec 2026): one page per Mon–Fri week.
 * The left side is the week as it happened, read from the week's recap (`lib/reports/recaps.ts`) and
 * the Progress days; the right side is your answer: Keep, Stop, Try (one line each) and one rule to
 * watch next week. Nothing here decides a grade: every figure comes from stored snapshots.
 *
 * Pure: the lab and the app build the same view from their own data.
 */
import { disciplineDay, disciplineStreak, isDayKey, LINE_BREAK } from "@chartemis/core";
import { resultIn, type GradedItem } from "@/lib/grading/figures";
import type { RepAmount } from "@/lib/reports/figures";
import type { RepEdgeScanRow, RepRecap } from "@/lib/reports/recaps";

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
  readonly journaled: boolean;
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

export interface RepWeekReview {
  /** The week's Monday, `YYYY-MM-DD`. */
  readonly monday: string;
  /** "Week of 9 Nov". */
  readonly label: string;
  /** "9–13 Nov 2026". */
  readonly rangeLabel: string;
  readonly prevHref: string | null;
  readonly nextHref: string | null;
  readonly figures: {
    readonly trades: number;
    /** Null with no trades. */
    readonly net: RepAmount | null;
    readonly discipline: { readonly score: number | null; readonly graded: number };
    readonly ruleBreaks: number;
    /** Mon–Fri days closed in your journal. */
    readonly journaled: number;
    /** Mon–Fri days that kept the discipline streak going (journaled, every rule kept). */
    readonly disciplined: number;
    /** The discipline streak as the week ended (Friday), and the best before then. */
    readonly streak: { readonly current: number; readonly best: number };
  };
  /** Monday to Friday, each tinted by its result (the calendar's rule). */
  readonly days: readonly ReviewDayTile[];
  /** Cumulative net R after each trade with an R, in close order (the hunt line); empty with none. */
  readonly curve: readonly { readonly label: string; readonly r: number; readonly cumulative: number }[];
  /** The rules missed this week that cost R, costliest first, each with its marks per trade. */
  readonly missedRules: readonly ReviewMissedRule[];
  /** Missed rules that cost nothing or did better when missed (luck, not a gain), shown apart. */
  readonly missedNoCost: readonly ReviewMissedRule[];
  /** Last week's rule to watch and how it went this week; null when none was picked. */
  readonly lastWatch: { readonly rule: ReviewRuleOption; readonly marks: readonly RuleMark[]; readonly kept: number; readonly decided: number } | null;
  /** The weeks around this one, newest first, for the picker. */
  readonly weeks: readonly ReviewWeekChip[];
  /** Graded rule-following trades this week (discretionary left out, Q140). */
  readonly graded: number;
  readonly recurringMistakes: RepRecap["recurringMistakes"];
  readonly fixFirst: RepRecap["fixFirst"] | null;
  readonly mistakeDescriptions: RepRecap["mistakeDescriptions"];
  readonly ruleBreaks: RepRecap["ruleBreaks"]["trades"];
  /** The week's recap, when there is one (4 or more trades). */
  readonly recapHref: string | null;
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

const fmtR = (r: number) => `${r < 0 ? "−" : "+"}${Math.abs(r).toFixed(2)}R`;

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
  const times = (r: RepEdgeScanRow) => `missed ${r.missed} of ${r.applied}`;
  if (costly) {
    const o = byId.get(costly.id)!;
    return { ruleId: o.id, text: o.text, model: o.model, reason: `Cost you ${fmtR(costly.costR!)} this week (${times(costly)}).` };
  }
  const most = [...live].sort((a, b) => b.missed - a.missed || b.applied - a.applied)[0];
  if (!most) return null;
  const o = byId.get(most.id)!;
  return { ruleId: o.id, text: o.text, model: o.model, reason: `Your most missed rule this week (${times(most)}).` };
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
const BREAKEVEN_R = 0.1;

export interface WeekReviewInput {
  readonly monday: string;
  /** The week's recap; null on a week with no trades. */
  readonly recap: RepRecap | null;
  readonly recapHref: string | null;
  /** Progress days (any range); the week's Mon–Fri and the days before it are read. */
  readonly days: readonly ReviewDay[];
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
}

export function weekReview(i: WeekReviewInput): RepWeekReview {
  const friday = addDays(i.monday, 4);
  const week = i.days.filter((d) => d.weekday && d.date >= i.monday && d.date <= friday);
  const upToFriday = i.days.filter((d) => d.weekday && d.date <= friday).sort((a, b) => (a.date < b.date ? -1 : 1));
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
      journaled: pd?.journaled ?? false,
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
  return {
    monday: i.monday,
    ...weekLabels(i.monday),
    prevHref: i.earliest !== null && prev >= mondayOf(i.earliest) ? i.hrefOf(prev) : null,
    nextHref: next <= i.latest ? i.hrefOf(next) : null,
    figures: {
      trades: r?.stats.trades ?? 0,
      net: r && r.stats.trades ? r.stats.net : null,
      discipline: r?.discipline ?? { score: null, graded: 0 },
      ruleBreaks: r?.ruleBreaks.trades.length ?? 0,
      journaled: week.filter((d) => d.journaled).length,
      disciplined: week.filter((d) => disciplineDay(asDiscipline(d)) === true).length,
      streak: disciplineStreak(upToFriday.map(asDiscipline)),
    },
    days,
    curve,
    missedRules,
    missedNoCost: withMarks.filter((row) => !costs(row)),
    lastWatch: i.previousWatch ? { rule: i.previousWatch, marks: lastMarks, kept: lastMarks.filter((m) => m === "met").length, decided: lastMarks.length } : null,
    weeks,
    graded: r?.edgeScan?.graded ?? 0,
    recurringMistakes: r?.recurringMistakes ?? [],
    fixFirst: r && r.stats.trades ? r.fixFirst : null,
    mistakeDescriptions: r?.mistakeDescriptions ?? {},
    ruleBreaks: r?.ruleBreaks.trades ?? [],
    recapHref: i.recapHref,
    suggestion: suggestWatchRule(scanRows, i.rules),
    rules: i.rules,
    saved: i.saved,
  };
}
