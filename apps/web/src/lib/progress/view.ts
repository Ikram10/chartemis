/**
 * The Progress Tracker as the screen draws it (design-direction §2.10), shared by the lab (the
 * fixture month) and the app (your journal and trades, Phase 4D-i). The builders are generic over
 * scored days; only each rule's "average" depends on the source, so the caller passes it.
 */
import { disciplineMark, disciplineStreak, followRate, scoreDay, streaks, type DayScore, type RuleOutcome } from "@chartemis/core";
import type { HeatMapCell } from "@/components/heat-map";

export type ProgressStage = "prepare" | "trade" | "reflect";
export type RuleId = "journal-by" | "playbook-match" | "stop-loss-match" | "max-loss-trade" | "max-loss-day" | "day-closed";

/** A rule as shown: one of the five master-plan rules or Day closed (audit P1-3), on or off, with its condition in words. */
export interface ProgressRuleRow {
  readonly id: RuleId;
  readonly stage: ProgressStage;
  readonly title: string;
  readonly format: "time" | "percent" | "risk" | "closed";
  readonly condition: string;
  readonly enabled: boolean;
  /** Journal by's time, "HH:MM" in your zone. */
  readonly limit?: string;
  /** Where the limit comes from. */
  readonly src: string;
  /** The stored rule's rev (the app); absent in the lab. */
  readonly rev?: number;
}

export const STAGES: readonly { id: ProgressStage; label: string }[] = [
  { id: "prepare", label: "Prepare" },
  { id: "trade", label: "Trade" },
  { id: "reflect", label: "Reflect" },
];

/** One rule on one day. */
export interface ProgressCheckRow {
  readonly date: string;
  readonly rule: RuleId;
  readonly outcome: RuleOutcome;
  /** The measured value behind the outcome, as shown ("07:12", "1 of 1"); null when nothing was measured or it is money. */
  readonly value: string | null;
  /** Max loss per day: the worst realised dip as % of the day's start (masked in privacy, Q49). */
  readonly pctOfBalance?: number;
  /** Journal by: a pass with the plan first saved after the limit but before the first entry (Q72). */
  readonly late?: boolean;
  /** Journal by while open: what it is due by. */
  readonly due?: "before-limit" | "before-first-entry" | null;
}

export interface ProgressDay {
  readonly date: string;
  readonly label: string;
  readonly checks: readonly ProgressCheckRow[];
  readonly score: DayScore;
  readonly isToday: boolean;
  /** Mon–Fri: only these days count toward the streak. */
  readonly weekday: boolean;
  /** You closed the day in your journal (Today → Close). */
  readonly journaled: boolean;
  /** At least one live trade opened that day. */
  readonly traded: boolean;
}

export interface RuleSummary {
  readonly rule: ProgressRuleRow;
  /** Today's check, or null when the rule isn't scored today (turned off). */
  readonly today: ProgressCheckRow | null;
  readonly met: number;
  readonly decided: number;
  readonly rate: number | null;
  /** Current run of met days for this rule (days it wasn't decided are skipped). */
  readonly streak: number;
  readonly average: { readonly kind: "text"; readonly text: string } | { readonly kind: "pct-of-balance"; readonly pct: number; readonly suffix: string };
}

export interface ProgressSummary {
  /**
   * The discipline streak (audit P2-1, Ikram 9 Dec 2026): Mon–Fri days journaled and within the
   * rules, no-trade days included (core `disciplineStreak`). It replaces the perfect-day and
   * journaling streaks. `mark` is the highest quiet mark (5, 10, 25, 50) the current run reached.
   */
  readonly streak: { readonly current: number; readonly best: number; readonly mark: number | null };
  readonly perfectDays: number;
  /** Finished days with at least one rule decided (today is left out until it ends, Q62). */
  readonly scoredDays: number;
  readonly periodScore: number | null;
  readonly met: number;
  readonly decided: number;
}

export interface ProgressView {
  readonly rules: readonly ProgressRuleRow[];
  readonly days: readonly ProgressDay[];
  readonly today: ProgressDay;
  readonly summaries: readonly RuleSummary[];
  readonly summary: ProgressSummary;
  readonly heatMap: readonly HeatMapCell[];
  /** "Nov 2026", "last 90 days". */
  readonly periodLabel: string;
  readonly editHref: string;
  /** A line under the rules table (the lab's note on unrecorded plan times). */
  readonly footnote: string;
}

export function ruleSummaries(rules: readonly ProgressRuleRow[], days: readonly ProgressDay[], today: ProgressDay, averages: Readonly<Record<RuleId, RuleSummary["average"]>>): RuleSummary[] {
  return rules.map((rule) => {
    const outcomes = days.flatMap((d) => d.checks.filter((c) => c.rule === rule.id).map((c) => c.outcome));
    const fr = followRate(outcomes);
    // Like the perfect-day streak, a rule's streak runs Mon–Fri; a weekend day still counts in its follow rate.
    const weekdays = days.filter((d) => d.weekday).flatMap((d) => d.checks.filter((c) => c.rule === rule.id).map((c) => c.outcome));
    const runs = streaks(weekdays.map((o) => (o === "met" ? true : o === "missed" ? false : null)));
    return { rule, today: today.checks.find((c) => c.rule === rule.id) ?? null, met: fr.met, decided: fr.decided, rate: fr.rate, streak: runs.current, average: averages[rule.id] };
  });
}

export function progressSummary(days: readonly ProgressDay[]): ProgressSummary {
  const period = scoreDay(days.flatMap((d) => d.checks.map((c) => c.outcome)));
  return {
    streak: (() => {
      const run = disciplineStreak(
        days.filter((d) => d.weekday).map((d) => ({ journaled: d.journaled, traded: d.traded, perfect: d.score.perfect, open: d.isToday && !d.journaled })),
      );
      return { ...run, mark: disciplineMark(run.current) };
    })(),
    perfectDays: days.filter((d) => d.score.perfect === true).length,
    scoredDays: days.filter((d) => d.score.perfect !== null).length,
    periodScore: period.score,
    met: period.met,
    decided: period.decided,
  };
}

/**
 * Where the heat map starts (audit P2-9, Ikram 10 Dec 2026): the Monday of the week you first saved
 * a journal entry (this week until you have one), never before the period read. A new account sees
 * a map that starts, not months of empty boxes; it grows week by week up to the period.
 */
export function heatMapFrom(from: string, journalStart: string | null, today: string): string {
  const start = journalStart ?? today;
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const monday = d.toISOString().slice(0, 10);
  return monday > from ? monday : from;
}

/** The heat map from `from` to `to` ("YYYY-MM-DD"), valued by day score; a day before `start` or with nothing decided is empty. */
export function progressHeatMap(days: readonly ProgressDay[], from: string, to: string, start: string, startLabel: string): HeatMapCell[] {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const cells: HeatMapCell[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
    const day = byDate.get(date);
    if (date < start) cells.push({ date, value: null, label: `${label}: ${startLabel}` });
    else if (!day || day.score.score === null) cells.push({ date, value: null, label: `${label}: no rules scored` });
    else cells.push({ date, value: day.score.score, label: `${label}: ${day.score.met} of ${day.score.decided} daily checks met${day.score.open ? `, ${day.score.open} open` : ""}` });
  }
  return cells;
}

/** Day closed's average: the days you closed out of those it applied to. */
export function closedShare(days: readonly ProgressDay[]): RuleSummary["average"] {
  const checks = days.flatMap((d) => d.checks.filter((c) => c.rule === "day-closed" && (c.outcome === "met" || c.outcome === "missed")));
  if (!checks.length) return { kind: "text", text: "No days to close yet" };
  return { kind: "text", text: `${checks.filter((c) => c.outcome === "met").length} of ${checks.length} days closed` };
}

/** One past day's score on the 30-day trend line (UI upgrade PR 4). */
export interface ScorePoint {
  readonly date: string;
  readonly label: string;
  /** Rules met ÷ decided, 0–1. */
  readonly score: number;
}

/**
 * Your norm (UI upgrade PR 4, Ikram 10 Dec 2026, the Whoop part): the day scores of the last `span`
 * calendar days before today that had something decided, oldest first, and their average. Today is
 * left out, so an open day never moves the norm it is compared with. Days with nothing decided are skipped.
 */
export function scoreTrend(days: readonly ProgressDay[], today: ProgressDay, span = 30): { points: ScorePoint[]; average: number | null } {
  const end = Date.parse(`${today.date}T00:00:00Z`);
  const start = end - span * 86_400_000;
  const points = days
    .filter((d) => !d.isToday && d.score.score !== null)
    .filter((d) => {
      const t = Date.parse(`${d.date}T00:00:00Z`);
      return t >= start && t < end;
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({ date: d.date, label: d.label, score: d.score.score! }));
  const average = points.length ? points.reduce((s, p) => s + p.score, 0) / points.length : null;
  return { points, average };
}

/** How a day ended, for the history's marks: open while any check can still change, and none when nothing was decided. */
export type DayState = "completed" | "partial" | "missed" | "open" | "none";

export function dayState(day: Pick<ProgressDay, "score"> | undefined): DayState {
  if (!day) return "none";
  const { met, decided, open } = day.score;
  if (open) return "open";
  if (!decided) return "none";
  return met === decided ? "completed" : met === 0 ? "missed" : "partial";
}

/** One decided day of a rule. */
export interface RuleMark {
  readonly date: string;
  readonly label: string;
  readonly met: boolean;
}

/** A rule's last decided days, oldest first: the marks behind its follow rate. Days it wasn't decided are left out, as the rate leaves them out. */
export function ruleMarks(days: readonly ProgressDay[], rule: RuleId, count = 10): RuleMark[] {
  return days
    .flatMap((d) => {
      const outcome = d.checks.find((c) => c.rule === rule)?.outcome;
      return outcome === "met" || outcome === "missed" ? [{ date: d.date, label: d.label, met: outcome === "met" }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-count);
}
