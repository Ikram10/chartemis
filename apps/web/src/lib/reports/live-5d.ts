/**
 * The live Reports part two (Phase 5D-ii): Compare, Calendar, Recaps and the bucket reports from the
 * analytics dataset, through the same builders as the lab (`compare.ts`, `calendar.ts`, `buckets.ts`,
 * core `recapFigures`). Pure, so the fixture month can run through it in tests.
 *
 * - Every figure reads each graded trade's stored snapshot only (non-negotiable 3): Discipline, the
 *   rule-break reason, the risk cap and the risk % (Q120, Q121), the emotion.
 * - A trade sits on the day it closed (Q126 applied); its day's mood, sleep and confidence are that
 *   day's (Q163 applied).
 */
import { pairLabel } from "@/lib/format";
import type { Insight } from "@chartemis/core";
import { addDays, dueRecaps, isDayKey, meetsPassMark, MONTH_NAMES, recapFigures, type GroupLine, type TagLibrary } from "@chartemis/core";
import type { Dataset, LiveTrade } from "@/lib/analytics/dataset";
import { dayLabel, scatterOf, type DashScatterPoint } from "@/lib/dashboard/figures";
import type { ParamsInput, SpecCategory } from "@/lib/analytics/filter-params";
import { filterFromParams } from "@/lib/analytics/filter-params";
import { monthHref, shiftMonth, type MonthRef } from "@/lib/dashboard/month-param";
import { disciplineOf } from "@/lib/grading/figures";
import type { ExecutionBiasView } from "@/components/reports/execution-bias-card";
import { executionBiasView, hasExecutionRatings } from "./execution-bias";
import { dayTimeReport, gradeSections, psychologyView, riskView, symbolSections, winsLossesView, type BucketSection, type PsychologyView, type RiskView, type WinsLossesView } from "./buckets";
import { calendarView, type CalendarView } from "./calendar";
import { COMPARE_GROUPS, compareFigures, compareGroupInput, groupParams, hasComparison, type CompareGroupId, type RepCompareSide } from "./compare";
import { edgeScan, recapId, recapInsights, type RepRecap, type RepRecapLine, type RepRecapSummary } from "./recaps";

/* ----------------------------------------------------------------- Compare ---------------------------------------------------------------- */

/** Both groups from the URL; null sides until the URL holds a comparison. */
export function liveCompare(
  trades: readonly LiveTrade[],
  params: ParamsInput,
  input: { readonly spec: readonly SpecCategory[]; readonly tagIndex: Dataset["tagIndex"]; readonly today: string; readonly breakevenR: number },
): { readonly groups: Record<CompareGroupId, string>; readonly sides: readonly [RepCompareSide, RepCompareSide] | null } {
  const groups = { a: groupParams(params, "a").toString(), b: groupParams(params, "b").toString() };
  if (!hasComparison(params)) return { groups, sides: null };
  const [a, b] = COMPARE_GROUPS.map((g) => compareGroupInput(params, g, input.today, (p) => filterFromParams(p, input.tagIndex), input.spec)) as [ReturnType<typeof compareGroupInput>, ReturnType<typeof compareGroupInput>];
  return { groups, sides: compareFigures(trades, [a, b], input.breakevenR) };
}

/* ---------------------------------------------------------------- Calendar ---------------------------------------------------------------- */

/** The Calendar on `month` (from `?month=YYYY-MM`), its links keeping every other param. */
export function liveCalendar(
  trades: readonly LiveTrade[],
  input: { readonly month: MonthRef; readonly today: string; readonly breakevenR: number; readonly journaled: ReadonlySet<string>; readonly pathname: string; readonly params: ParamsInput },
): CalendarView {
  const { month, pathname, params } = input;
  const href = (year: number, m: number) => monthHref(pathname, params, { year, month: m });
  const view = calendarView(trades, { year: month.year, month: month.month, today: input.today, breakevenR: input.breakevenR, journaled: input.journaled, href });
  // "This month" drops the param, so the page opens on today's month.
  return view.nav ? { ...view, nav: { ...view.nav, currentMonth: monthHref(pathname, params, null), prevYear: href(shiftMonth(month, -12).year, month.month), nextYear: href(shiftMonth(month, 12).year, month.month) } } : view;
}

/** The trades the Calendar's statistics cover: the month shown. */
export const monthTrades = (trades: readonly LiveTrade[], month: MonthRef) => {
  const prefix = `${month.year}-${String(month.month).padStart(2, "0")}-`;
  return trades.filter((t) => t.day.startsWith(prefix));
};

/* ----------------------------------------------------------------- Recaps ----------------------------------------------------------------- */

const short = (key: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`));
const weekdayShort = (key: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`));
/** "2–6 Nov 2026", "30 Nov – 4 Dec 2026". */
function span(from: string, to: string): string {
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))}–${short(to)}`;
  return `${short(from).replace(/ \d{4}$/, from.slice(0, 4) === to.slice(0, 4) ? "" : ` ${from.slice(0, 4)}`)} – ${short(to)}`;
}

export interface LiveRecapInput {
  readonly today: string;
  readonly viewed: ReadonlySet<string>;
  readonly accountLabel: string;
  readonly library: TagLibrary;
  readonly modelNames: ReadonlyMap<string, string>;
  readonly grades: Dataset["grades"];
  /** Each graded trade's risk % and the cap it was graded against (Q120, Q121), for a rule break's reason. */
  readonly riskChecks?: Dataset["riskChecks"];
  readonly breakevenR: number;
  /** "/reports/recaps/" or the lab twin's. */
  readonly hrefBase: string;
  readonly tradeHrefBase: string;
  /** The insights over these trades (5E-ii). */
  readonly insights?: readonly Insight[];
  /** Where an insight's row links: the period's trades carrying it; absent in the lab. */
  readonly insightHref?: (key: string, from: string, to: string) => string;
}

/** The recaps due by today, newest first. */
export function liveRecapList(trades: readonly LiveTrade[], input: LiveRecapInput): RepRecapSummary[] {
  return dueRecaps(trades, input.today).map((p) => {
    const id = recapId(p.kind, p.from);
    return {
      id,
      kind: p.kind,
      label: p.kind === "weekly" ? `Week of ${dayLabel(p.from)}` : `${MONTH_NAMES[Number(p.from.slice(5, 7)) - 1]} ${p.from.slice(0, 4)}`,
      created: `${weekdayShort(p.due)} ${short(p.due)}`,
      rangeLabel: span(p.from, p.to),
      trades: trades.filter((t) => t.day >= p.from && t.day <= p.to && (p.kind === "monthly" || isWeekday(t.day))).length,
      accountLabel: input.accountLabel,
      sample: false,
      viewed: input.viewed.has(id),
      href: `${input.hrefBase}${id}`,
    };
  });
}

const isWeekday = (key: string) => {
  const d = new Date(`${key}T00:00:00Z`).getUTCDay();
  return d >= 1 && d <= 5;
};

const pct = (v: number) => `${Number(v.toFixed(2))}%`;

/**
 * Why a graded trade is a rule break, from its stored snapshot (non-negotiable 2): its missed hard
 * rules first, then a risk above the cap it was graded against (Q120; exactly on it is within), then
 * a score below the model's pass mark as graded, naming the failed sections. A score at the pass mark
 * is never given as the reason (a 4/5 with one failed section is within it).
 */
export function breakReason(
  groups: readonly { readonly title: string; readonly graded: boolean; readonly rules: readonly { readonly text: string; readonly kind: string; readonly result: string }[] }[] | undefined,
  check: { readonly riskPct: number | null; readonly capPct: number | null; readonly score?: { readonly passed: number; readonly total: number } | null; readonly passMark?: number | null } | undefined,
): string {
  if (!groups) return "Rule break";
  const hard = groups.flatMap((g) => g.rules.filter((r) => r.kind === "hard" && r.result === "missed").map((r) => r.text));
  if (hard.length) return hard.map((t) => `Hard rule missed: ${t}`).join(" · ");
  const reasons: string[] = [];
  if (check && check.riskPct !== null && check.capPct !== null && check.riskPct - check.capPct > 1e-9) reasons.push(`Risk above your cap (${pct(check.riskPct)} > ${pct(check.capPct)})`);
  const score = check?.score;
  if (score && check?.passMark !== undefined && !meetsPassMark(score, check.passMark ?? null)) {
    const failed = groups.filter((g) => g.graded && g.rules.some((r) => r.result === "missed")).map((g) => g.title);
    reasons.push(`Below the pass mark (${score.passed} of ${score.total})${failed.length ? `: ${failed.join(", ")} failed` : ""}`);
  }
  return reasons.length ? reasons.join(" · ") : "Rule break";
}

/**
 * A recap's Mistakes or Setups category: the active one, else the newest archived one (past trades
 * keep its tags, Q-D), so an archived library never reads as "no mistakes".
 */
export const categoryOf = (library: TagLibrary, kind: "mistakes" | "setups") => library.find((c) => c.kind === kind && !c.archived) ?? [...library].reverse().find((c) => c.kind === kind);

const line = (l: GroupLine): RepRecapLine => ({ name: l.name, trades: l.trades, winRatePct: l.winRatePct, avgR: l.avgR });

/** One recap by id; null when it isn't due (or doesn't exist). */
export function liveRecap(trades: readonly LiveTrade[], id: string, input: LiveRecapInput & { readonly backHref: string }): RepRecap | null {
  const summary = liveRecapList(trades, input).find((r) => r.id === id);
  const period = dueRecaps(trades, input.today).find((p) => recapId(p.kind, p.from) === id);
  if (!summary || !period || !isDayKey(period.from)) return null;
  return recapOf(trades, period, summary, input);
}

/**
 * A Mon–Fri week's recap figures for the weekly review, whether or not its recap is due yet (a week
 * is reviewed from its Friday, its recap is due the Monday after) and whatever its trade count (the
 * recap list needs 4). Null on a week with no trades.
 */
export function liveWeekRecap(trades: readonly LiveTrade[], monday: string, input: LiveRecapInput & { readonly backHref: string }): RepRecap | null {
  if (!isDayKey(monday)) return null;
  const period = { kind: "weekly" as const, from: monday, to: addDays(monday, 4), due: addDays(monday, 7) };
  const count = trades.filter((t) => t.day >= period.from && t.day <= period.to && isWeekday(t.day)).length;
  if (!count) return null;
  const id = recapId("weekly", monday);
  const summary: RepRecapSummary = {
    id,
    kind: "weekly",
    label: `Week of ${dayLabel(monday)}`,
    created: `${weekdayShort(period.due)} ${short(period.due)}`,
    rangeLabel: span(period.from, period.to),
    trades: count,
    accountLabel: input.accountLabel,
    sample: false,
    viewed: input.viewed.has(id),
    href: `${input.hrefBase}${id}`,
  };
  return recapOf(trades, period, summary, input);
}

function recapOf(
  trades: readonly LiveTrade[],
  period: { readonly kind: "weekly" | "monthly"; readonly from: string; readonly to: string },
  summary: RepRecapSummary,
  input: LiveRecapInput & { readonly backHref: string },
): RepRecap {
  const inPeriod = trades.filter((t) => t.day >= period.from && t.day <= period.to && (period.kind === "monthly" || isWeekday(t.day)));
  const mistakes = categoryOf(input.library, "mistakes");
  const setups = categoryOf(input.library, "setups");
  const name = (m: string | null) => (m ? (input.modelNames.get(m) ?? "Deleted model") : null);
  const f = recapFigures(inPeriod, {
    mistakesCategory: mistakes?.id ?? "",
    // Discretionary trades are shown apart (Q140): no model line.
    modelOf: (t) => (t.discretionary ? null : name(t.model)),
    setupOf: (t) => (setups ? (t.tags.find((x) => x.category === setups.id)?.value ?? null) : null),
    breakevenR: input.breakevenR,
  });
  // Discretionary trades are shown apart (Q140): out of the score and out of its count.
  const graded = inPeriod.flatMap((t) => {
    const g = input.grades.get(t.id);
    return g && !g.snapshot.discretionary ? [g] : [];
  });
  const descriptions = new Map(mistakes ? mistakes.tags.flatMap((t) => (t.description ? [[t.value, t.description] as const] : [])) : []);
  const values = [...f.recurringMistakes.map((m) => m.value), ...(f.fixFirst.kind === "cost" ? [f.fixFirst.value] : f.fixFirst.kind === "none" ? f.fixFirst.outperformed.map((m) => m.value) : [])];
  return {
    ...summary,
    stats: {
      trades: f.stats.trades,
      net: { r: f.stats.withR ? f.stats.net.r : null, usd: f.stats.net.money, pips: f.stats.net.pips },
      winRatePct: f.stats.winRatePct,
      profitFactor: f.stats.profitFactor,
      expectancyR: f.stats.expectancyR,
      expectancyTrades: f.stats.expectancyTrades,
    },
    discipline: disciplineOf(graded),
    byModel: f.byModel.map(line),
    bySetup: f.bySetup.map(line),
    ruleBreaks: {
      trades: f.ruleBreaks.trades.map((t) => ({
        id: t.id,
        href: `${input.tradeHrefBase}${t.id}`,
        title: `${dayLabel(t.day)} · ${pairLabel(t.symbol)} ${t.direction} · ${t.discretionary ? "Discretionary" : (name(t.model) ?? "No model")}`,
        r: t.r,
        reason: breakReason(input.grades.get(t.id)?.snapshot.groups, input.riskChecks?.get(t.id)),
      })),
      netR: f.ruleBreaks.netR,
    },
    recurringMistakes: f.recurringMistakes,
    fixFirst: f.fixFirst,
    mistakeDescriptions: Object.fromEntries(values.flatMap((v) => (descriptions.has(v) ? [[v, descriptions.get(v)!]] : []))),
    backHref: input.backHref,
    insights: recapInsights(
      (input.insights ?? []).filter((i) => i.day >= period.from && i.day <= period.to && (period.kind === "monthly" || isWeekday(i.day))),
      input.insightHref ? (key) => input.insightHref!(key, period.from, period.to) : undefined,
    ),
    edgeScan: period.kind === "weekly" ? edgeScan(graded) : null,
  };
}

/* ------------------------------------------------------------- Bucket reports ------------------------------------------------------------- */

export type LiveBucketBody =
  | { readonly tab: "day-time" | "symbols" | "grades"; readonly sections: readonly BucketSection[]; readonly bias?: ExecutionBiasView; readonly scatter?: { readonly points: readonly DashScatterPoint[]; readonly trades: number; readonly zoneLabel?: string } }
  | { readonly tab: "risk"; readonly risk: RiskView }
  | { readonly tab: "wins-losses"; readonly winsLosses: WinsLossesView }
  | { readonly tab: "psychology"; readonly psychology: PsychologyView };

export interface LiveBucketInput {
  readonly breakevenR: number;
  readonly riskChecks: Dataset["riskChecks"];
  readonly emotions: Dataset["emotions"];
  readonly library: TagLibrary;
  readonly modelNames: ReadonlyMap<string, string>;
  /** Your sessions and execution windows, in your order. */
  readonly labels: { readonly sessions: readonly string[]; readonly windows: readonly string[] };
  /** Each trading day's worst realised dip, % (from the Reports figures); omit when not read. */
  readonly dayDips?: readonly { readonly label: string; readonly pct: number }[];
  readonly dailyStopPct?: number | null;
  /** The journal's scores by day; omit outside Mood & psychology. */
  readonly dayScores?: ReadonlyMap<string, { readonly mood: number | null; readonly sleep: number | null; readonly confidence: number | null }>;
}

export function liveBuckets(tab: LiveBucketBody["tab"], trades: readonly LiveTrade[], input: LiveBucketInput): LiveBucketBody {
  const be = input.breakevenR;
  switch (tab) {
    case "day-time":
      return { tab, sections: dayTimeReport(trades, input.labels, be), scatter: { points: scatterOf(trades), trades: trades.length } };
    case "symbols":
      return { tab, sections: symbolSections(trades, be) };
    case "grades":
      // Execution ratings vs results (0036), once any graded trade carries a rating.
      return { tab, sections: gradeSections(trades, be), ...(hasExecutionRatings(trades) ? { bias: executionBiasView(trades, be) } : {}) };
    case "risk":
      return {
        tab,
        risk: riskView(trades, {
          breakevenR: be,
          // The cap and risk % as graded (Q121); an ungraded trade isn't checked.
          checkOf: (t) => input.riskChecks.get(t.id) ?? null,
          ...(input.dayDips ? { dayDips: input.dayDips } : {}),
          dailyStopPct: input.dailyStopPct ?? null,
        }),
      };
    case "wins-losses": {
      const mistakes = categoryOf(input.library, "mistakes");
      return {
        tab,
        winsLosses: winsLossesView(trades, {
          breakevenR: be,
          ...(mistakes ? { mistakesCategory: mistakes.id } : {}),
          modelLabelOf: (t) => (t.discretionary ? "Discretionary" : t.model ? (input.modelNames.get(t.model) ?? "Deleted model") : "No model"),
          noneLabel: "None",
        }),
      };
    }
    case "psychology":
      return {
        tab,
        psychology: psychologyView(
          trades,
          (t) => {
            const d = input.dayScores?.get(t.day);
            return { mood: d?.mood ?? null, sleep: d?.sleep ?? null, confidence: d?.confidence ?? null, emotion: input.emotions.get(t.id) ?? null };
          },
          be,
        ),
      };
  }
}
