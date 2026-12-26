/**
 * The bucket reports' views (Phase 5D): Day & Time, Symbols, Risk, Wins vs Losses and Mood &
 * psychology, from core `analytics/buckets.ts`. Pure, so the lab (fixture month) and the app share
 * them; plain data, so a server page can hand them to the client. R is nullable throughout (never 0R).
 */
import {
  bucketBy,
  CAP_BANDS,
  keptRules,
  processOutcome,
  PROCESS_OUTCOME_LABELS,
  PROCESS_OUTCOME_ORDER,
  tradeResult,
  capBandOf,
  dayTimeBuckets,
  daysPastStop,
  psychologyBuckets,
  quartileBuckets,
  R_BANDS,
  rBandOf,
  riskAdherence,
  symbolBuckets,
  winsVsLosses,
  type AnalyticsTrade,
  type Bucket,
  type PsychologyInput,
  type ResultSide,
  type RiskCheck,
  type Share,
  type StatAmount,
} from "@chartemis/core";
import { pairLabel, rangeLabel } from "@/lib/format";
import { tagLabel } from "@/lib/tags/label";
import type { RepAmount } from "./figures";

const amount = (a: StatAmount, withR: number): RepAmount => ({ r: withR ? a.r : null, usd: a.money, pips: a.pips });

export interface RepBucket {
  readonly key: string;
  readonly label: string;
  readonly none: boolean;
  readonly trades: number;
  readonly withR: number;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  readonly winRatePct: number | null;
  readonly profitFactor: number | null;
  readonly net: RepAmount;
  readonly avgR: number | null;
  readonly avgWin: RepAmount | null;
  readonly avgLoss: RepAmount | null;
  readonly volume: number;
  /** A size band's values (lots), formatted and masked on the page (Q49). */
  readonly range?: { readonly lo: number; readonly hi: number };
}

export function repBucket(b: Bucket): RepBucket {
  return {
    key: b.key,
    label: b.label,
    none: b.none,
    trades: b.trades,
    withR: b.withR,
    wins: b.wins,
    breakevens: b.breakevens,
    losses: b.losses,
    winRatePct: b.winRatePct,
    profitFactor: b.profitFactor,
    net: amount(b.net, b.withR),
    avgR: b.avgR,
    avgWin: b.avgWin ? amount(b.avgWin, 1) : null,
    avgLoss: b.avgLoss ? amount(b.avgLoss, 1) : null,
    volume: b.volume,
    ...(b.range ? { range: b.range } : {}),
  };
}

/** One card: a chart and a table over its buckets; `variants` add a picker (time slot sizes). */
export interface BucketSection {
  readonly id: string;
  readonly title: string;
  /** The table's first column ("Day", "Hour", "Instrument"). */
  readonly column: string;
  readonly description?: string;
  /** The buckets are split by result, so a win rate or profit factor per bucket would only repeat its name. */
  readonly byResult?: true;
  /** Hidden when it has fewer than two buckets with trades (a single month repeats the page's total). */
  readonly hideIfSingle?: boolean;
  /** Band labels are size ranges: formatted on the page, masked in privacy. */
  readonly lots?: boolean;
  /** The size unit of a size section ("lot", "contract"): sizes in different units are never banded together (V1.2 P2-a). */
  readonly unit?: string;
  readonly buckets: readonly RepBucket[];
  readonly variants?: readonly { readonly id: string; readonly label: string; readonly buckets: readonly RepBucket[] }[];
}

const reps = (list: readonly Bucket[]) => list.map(repBucket);

/* ------------------------------------------------------------- Sessions and windows ------------------------------------------------------------- */

/** A derived label (session or window) as buckets: your order first, then any other
 * label the trades carry. Shown as the rest of the app shows them ("London", "8–9am"); keys stay as stored. */
export function labelSection<T extends AnalyticsTrade>(
  trades: readonly T[],
  id: string,
  title: string,
  column: string,
  description: string,
  labelOf: (t: T) => string | null,
  order: readonly string[],
  noneLabel: string,
  breakevenR: number,
): BucketSection {
  const extra = [...new Set(trades.flatMap((t) => (labelOf(t) === null || order.includes(labelOf(t)!) ? [] : [labelOf(t)!])))].sort();
  const defs = [...order, ...extra].map((label) => ({ key: label, label: rangeLabel(tagLabel(label)) }));
  return { id, title, column, description, buckets: bucketBy(trades, defs, labelOf, { breakevenR, noneLabel }).map(repBucket) };
}

/** `labels`: your sessions (or windows) in your order, so one with no trades reads as a gap. */
export const sessionSection = (trades: readonly AnalyticsTrade[], labels: readonly string[], breakevenR: number): BucketSection =>
  labelSection(trades, "session", "Sessions", "Session", "By the session each trade opened in, from your settings.", (t) => t.session, labels, "No session", breakevenR);
export const windowSection = (trades: readonly AnalyticsTrade[], labels: readonly string[], breakevenR: number): BucketSection =>
  labelSection(trades, "window", "Execution windows", "Window", "By the execution window each trade opened in.", (t) => t.window, labels, "No window", breakevenR);

/* ------------------------------------------------------------------- Day & Time ------------------------------------------------------------------- */

export function dayTimeSections(trades: readonly AnalyticsTrade[], breakevenR: number): BucketSection[] {
  const d = dayTimeBuckets(trades, { breakevenR });
  return [
    { id: "weekday", title: "Day of the week", column: "Day closed", description: "Day closed, your time zone.", buckets: reps(d.weekday) },
    {
      id: "time",
      title: "Time of day",
      column: "Open time",
      description: "Time opened, your time zone.",
      buckets: reps(d.hour),
      variants: [
        { id: "60", label: "Hour", buckets: reps(d.hour) },
        { id: "30", label: "30 minutes", buckets: reps(d.slot30) },
        { id: "15", label: "15 minutes", buckets: reps(d.slot15) },
        { id: "5", label: "5 minutes", buckets: reps(d.slot5) },
      ],
    },
    { id: "hold", title: "Hold time", column: "Hold time", description: "From open to close.", buckets: reps(d.hold) },
    { id: "week", title: "Week", column: "Week", description: "Monday weeks, by close day.", buckets: reps(d.week), hideIfSingle: true },
    { id: "month", title: "Month", column: "Month", description: "By close day.", buckets: reps(d.month), hideIfSingle: true },
  ];
}

/** Reports → Day & time: the day, then your sessions and execution windows (their tag tabs lead here, 25 Dec 2026), then the clock. */
export function dayTimeReport(trades: readonly AnalyticsTrade[], labels: { readonly sessions: readonly string[]; readonly windows: readonly string[] }, breakevenR: number): BucketSection[] {
  const [weekday, ...rest] = dayTimeSections(trades, breakevenR);
  return [weekday!, sessionSection(trades, labels.sessions, breakevenR), windowSection(trades, labels.windows, breakevenR), ...rest];
}

/* --------------------------------------------------------------------- Symbols -------------------------------------------------------------------- */

export function symbolSections(trades: readonly AnalyticsTrade[], breakevenR: number): BucketSection[] {
  return [{ id: "symbol", title: "Instruments", column: "Instrument", description: "Most traded first.", buckets: reps(symbolBuckets(trades, { breakevenR })).map((b) => ({ ...b, label: pairLabel(b.label) })) }];
}

/* ---------------------------------------------------------------------- Grades -------------------------------------------------------------------- */

/**
 * Process vs outcome (Ikram, 11 Dec 2026), best first: kept-rules results, then rule breaks; the
 * breakeven rows only when some trade is there. Then graded trades with no result to judge
 * (discretionary, or no R), then the trades not graded yet.
 */
const OUTCOME_DEFS = [
  ...PROCESS_OUTCOME_ORDER.map((o) => ({ key: o, label: PROCESS_OUTCOME_LABELS[o].label, always: !o.endsWith("breakeven") })),
  { key: "discretionary", label: "Discretionary", always: false },
  { key: "no-r", label: "Graded, no R", always: false },
];

/** Each trade's process-vs-outcome result, from its stored grade and its result (non-negotiable 3: a past grade never moves). */
export function outcomeKey(t: AnalyticsTrade, breakevenR: number): string | null {
  if (!t.graded) return null;
  if (t.discretionary) return "discretionary";
  return processOutcome(keptRules(t.letter ?? null), tradeResult(t.r, t.breakevenR ?? breakevenR)) ?? "no-r";
}

export function gradeSections(trades: readonly AnalyticsTrade[], breakevenR: number, options: { readonly notGraded?: boolean } = {}): BucketSection[] {
  return [
    {
      id: "grade",
      title: "Rules vs results",
      column: "Result",
      byResult: true,
      description: "Did the trade keep your rules, and did it win? Discretionary trades sit apart.",
      buckets: reps(bucketBy(trades, OUTCOME_DEFS, (t) => outcomeKey(t, breakevenR), { breakevenR, ...(options.notGraded === false ? {} : { noneLabel: "Not graded" }) })),
    },
  ];
}

/* ----------------------------------------------------------------------- Risk --------------------------------------------------------------------- */

export interface RiskView {
  readonly sections: readonly BucketSection[];
  readonly adherence: {
    readonly checked: number;
    readonly unchecked: number;
    readonly above: RepBucket | null;
    readonly within: RepBucket | null;
    /** Null when the daily stop is off or the day dips couldn't be read. */
    readonly daysPastStop: { readonly decided: number; readonly dailyStopPct: number; readonly past: readonly { readonly label: string; readonly pct: number }[] } | null;
  };
}

export interface RiskInput<T extends AnalyticsTrade> {
  readonly breakevenR: number;
  /** The trade's risk % and the cap it was graded against; null when not graded. */
  readonly checkOf: (t: T) => RiskCheck | null;
  /** Each trading day's worst realised dip, % of its starting balance (≤ 0); omit when not known. */
  readonly dayDips?: readonly { readonly label: string; readonly pct: number }[];
  readonly dailyStopPct?: number | null;
}

const lotsLabel = (v: number) => v.toFixed(2);

const capital = (w: string) => `${w[0]!.toUpperCase()}${w.slice(1)}`;

/**
 * Position size bands, one section per size unit (V1.2 P2-a): lots, contracts and shares are never
 * banded together. A trade with no unit known is in lots.
 */
export function sizeSections<T extends AnalyticsTrade & { readonly sizeUnit?: string }>(trades: readonly T[], breakevenR: number): BucketSection[] {
  const units = [...new Set(trades.map((t) => t.sizeUnit ?? "lot"))].sort();
  if (!units.length) units.push("lot");
  const one = units.length === 1;
  return units.map((unit) => {
    const words = `${unit}s`;
    const own = trades.filter((t) => (t.sizeUnit ?? "lot") === unit);
    return {
      id: one && unit === "lot" ? "lots" : `size-${unit}`,
      title: one ? "Position size" : `Position size: ${words}`,
      column: capital(words),
      lots: true,
      unit,
      description: `Bands by ${words} from your own trades (up to four); equal sizes stay together.${one ? "" : ` Only trades sized in ${words}: sizes in other units are banded on their own.`}`,
      buckets: reps(quartileBuckets(own, (t) => t.lots, lotsLabel, { breakevenR })),
    };
  });
}

export function riskView<T extends AnalyticsTrade>(trades: readonly T[], input: RiskInput<T>): RiskView {
  const { breakevenR } = input;
  const adherence = riskAdherence(trades, input.checkOf, { breakevenR });
  const stop = input.dailyStopPct ?? null;
  const past = input.dayDips ? daysPastStop(input.dayDips.map((d) => ({ day: d.label, pct: d.pct, label: d.label })), stop) : null;
  return {
    sections: [
      {
        id: "r",
        title: "R-multiple",
        column: "Net R",
        description: "Each trade's net R; breakeven is your account's threshold. A trade with no stop has no R.",
        buckets: reps(bucketBy(trades, R_BANDS, (t) => rBandOf(t.r, t.breakevenR ?? breakevenR), { breakevenR, noneLabel: "No R (no stop)" })),
      },
      {
        id: "risk",
        title: "Risk against your cap",
        column: "Planned risk",
        description: "Each graded trade's planned risk as a share of the cap it was graded against. Exactly on the cap is within it.",
        buckets: reps(bucketBy(trades, CAP_BANDS, (t) => capBandOf(input.checkOf(t)), { breakevenR, noneLabel: "Not checked" })),
      },
      ...sizeSections(trades, breakevenR),
    ],
    adherence: {
      checked: adherence.checked,
      unchecked: adherence.unchecked,
      above: adherence.above ? repBucket(adherence.above) : null,
      within: adherence.within ? repBucket(adherence.within) : null,
      daysPastStop: past && stop !== null ? { decided: past.decided, dailyStopPct: stop, past: past.past.map((d) => ({ label: d.label, pct: d.pct })) } : null,
    },
  };
}

/* ------------------------------------------------------------------ Wins vs Losses ---------------------------------------------------------------- */

export interface RepResultSide {
  readonly result: "win" | "breakeven" | "loss";
  readonly trades: number;
  readonly net: RepAmount | null;
  readonly avg: RepAmount | null;
  readonly avgHoldMin: number | null;
  readonly avgLots: number | null;
  readonly avgPlannedR: number | null;
  readonly plannedRTrades: number;
  readonly bySession: readonly Share[];
  readonly byWindow: readonly Share[];
  readonly byModel: readonly Share[];
  readonly byWeekday: readonly Share[];
  readonly topMistakes: readonly Share[];
}

export interface WinsLossesView {
  readonly win: RepResultSide;
  readonly breakeven: RepResultSide;
  readonly loss: RepResultSide;
  readonly noR: number;
  /** The one size unit the trades share; null when they mix units, so no average size is shown (V1.2 P2-a). */
  readonly sizeUnit: string | null;
}

function side(s: ResultSide): RepResultSide {
  // Every trade on a side has an R (a result is decided on it).
  return {
    result: s.result,
    trades: s.trades.length,
    net: s.trades.length ? amount(s.net, 1) : null,
    avg: s.avg ? amount(s.avg, 1) : null,
    avgHoldMin: s.avgHoldMin,
    avgLots: s.avgLots,
    avgPlannedR: s.avgPlannedR,
    plannedRTrades: s.plannedRTrades,
    bySession: s.bySession.map((x) => ({ ...x, label: tagLabel(x.label) })),
    byWindow: s.byWindow.map((x) => ({ ...x, label: rangeLabel(x.label) })),
    byModel: s.byModel,
    byWeekday: s.byWeekday,
    topMistakes: s.topMistakes,
  };
}

export function winsLossesView<T extends AnalyticsTrade & { readonly sizeUnit?: string }>(trades: readonly T[], options: { breakevenR: number; mistakesCategory?: string; modelLabelOf?: (t: T) => string; noneLabel?: string }): WinsLossesView {
  const w = winsVsLosses(trades, options);
  const units = new Set(trades.map((t) => t.sizeUnit ?? "lot"));
  const sizeUnit = units.size <= 1 ? ([...units][0] ?? "lot") : null;
  // Lots, contracts and shares are never averaged together.
  const sided = (r: ResultSide) => (sizeUnit === null ? { ...side(r), avgLots: null } : side(r));
  return { win: sided(w.win), breakeven: sided(w.breakeven), loss: sided(w.loss), noR: w.noR, sizeUnit };
}

/* --------------------------------------------------------------- Mood & psychology --------------------------------------------------------------- */

export interface PsychologyView {
  readonly sections: readonly BucketSection[];
  /** Trades with any score or emotion recorded. */
  readonly recorded: number;
  readonly trades: number;
}

export function psychologyView<T extends AnalyticsTrade>(trades: readonly T[], inputOf: (t: T) => PsychologyInput, breakevenR: number): PsychologyView {
  const p = psychologyBuckets(trades, inputOf, { breakevenR });
  return {
    recorded: p.recorded,
    trades: trades.length,
    sections: [
      { id: "mood", title: "Mood before the session", column: "Mood", description: "Your day's pre-session mood, 1–10.", buckets: reps(p.mood) },
      { id: "sleep", title: "Sleep", column: "Sleep", description: "Your day's sleep score, 1–10.", buckets: reps(p.sleep) },
      { id: "confidence", title: "Confidence", column: "Confidence", description: "Your day's confidence, 1–10.", buckets: reps(p.confidence) },
      { id: "emotion", title: "Emotion on the trade", column: "Emotion", description: "The emotion you tagged when you graded it.", buckets: reps(p.emotion) },
    ],
  };
}
