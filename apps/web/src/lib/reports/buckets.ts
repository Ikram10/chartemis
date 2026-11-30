/**
 * The bucket reports' views (Phase 5D): Day & Time, Symbols, Risk, Wins vs Losses and Mood &
 * psychology, from core `analytics/buckets.ts`. Pure, so the lab (fixture month) and the app share
 * them; plain data, so a server page can hand them to the client. R is nullable throughout (never 0R).
 */
import {
  bucketBy,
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
  };
}

/** One card: a chart and a table over its buckets; `variants` add a picker (time slot sizes). */
export interface BucketSection {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly buckets: readonly RepBucket[];
  readonly variants?: readonly { readonly id: string; readonly label: string; readonly buckets: readonly RepBucket[] }[];
}

const reps = (list: readonly Bucket[]) => list.map(repBucket);

/* ------------------------------------------------------------------- Day & Time ------------------------------------------------------------------- */

export function dayTimeSections(trades: readonly AnalyticsTrade[], breakevenR: number): BucketSection[] {
  const d = dayTimeBuckets(trades, { breakevenR });
  return [
    { id: "weekday", title: "Day of the week", description: "By the day each trade closed, in your time zone.", buckets: reps(d.weekday) },
    {
      id: "time",
      title: "Time of day",
      description: "By the time each trade opened, in your time zone.",
      buckets: reps(d.hour),
      variants: [
        { id: "60", label: "Hour", buckets: reps(d.hour) },
        { id: "30", label: "30 minutes", buckets: reps(d.slot30) },
        { id: "15", label: "15 minutes", buckets: reps(d.slot15) },
        { id: "5", label: "5 minutes", buckets: reps(d.slot5) },
      ],
    },
    { id: "hold", title: "Hold time", description: "From open to close.", buckets: reps(d.hold) },
    { id: "week", title: "Week", description: "Monday weeks, by close day.", buckets: reps(d.week) },
    { id: "month", title: "Month", description: "By close day.", buckets: reps(d.month) },
  ];
}

/* --------------------------------------------------------------------- Symbols -------------------------------------------------------------------- */

export function symbolSections(trades: readonly AnalyticsTrade[], breakevenR: number): BucketSection[] {
  return [{ id: "symbol", title: "Instruments", description: "Most traded first.", buckets: reps(symbolBuckets(trades, { breakevenR })) }];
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
  /** The trade's planned risk as a % of the balance before it; null when unknown. */
  readonly riskPctOf: (t: T) => number | null;
  /** Each trading day's worst realised dip, % of its starting balance (≤ 0); omit when not known. */
  readonly dayDips?: readonly { readonly label: string; readonly pct: number }[];
  readonly dailyStopPct?: number | null;
}

const lotsLabel = (v: number) => `${Number(v.toFixed(2))} lots`;
const pctLabel = (v: number) => `${Number(v.toFixed(2))}%`;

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
        description: "Each trade's net R; breakeven is your account's threshold. A trade with no stop has no R.",
        buckets: reps(bucketBy(trades, R_BANDS, (t) => rBandOf(t.r, t.breakevenR ?? breakevenR), { breakevenR, noneLabel: "No R (no stop)" })),
      },
      { id: "lots", title: "Position size", description: "Quarters of your own trades by lots, so the bands fit your account.", buckets: reps(quartileBuckets(trades, (t) => t.lots, lotsLabel, { breakevenR })) },
      {
        id: "risk",
        title: "Risk per trade",
        description: "Quarters of your own trades by planned risk, % of the balance before the trade.",
        buckets: reps(quartileBuckets(trades, input.riskPctOf, pctLabel, { breakevenR, noneLabel: "Not known" })),
      },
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
    bySession: s.bySession,
    byWindow: s.byWindow,
    byModel: s.byModel,
    byWeekday: s.byWeekday,
    topMistakes: s.topMistakes,
  };
}

export function winsLossesView<T extends AnalyticsTrade>(trades: readonly T[], options: { breakevenR: number; mistakesCategory?: string; modelLabelOf?: (t: T) => string; noneLabel?: string }): WinsLossesView {
  const w = winsVsLosses(trades, options);
  return { win: side(w.win), breakeven: side(w.breakeven), loss: side(w.loss), noR: w.noR };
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
      { id: "mood", title: "Mood before the session", description: "Your day's pre-session mood, 1–10.", buckets: reps(p.mood) },
      { id: "sleep", title: "Sleep", description: "Your day's sleep score, 1–10.", buckets: reps(p.sleep) },
      { id: "confidence", title: "Confidence", description: "Your day's confidence, 1–10.", buckets: reps(p.confidence) },
      { id: "emotion", title: "Emotion on the trade", description: "The emotion you tagged when you graded it.", buckets: reps(p.emotion) },
    ],
  };
}
