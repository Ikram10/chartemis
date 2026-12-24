/**
 * Bucket reports (Phase 5D, docs/phases/phase-5.md): Day & Time, Symbols, Risk, Wins vs Losses and
 * Mood & psychology. Every bucket is a set of closed trades with its count, so the screens can grey
 * a bucket under 10 trades. Nullable R as everywhere (non-negotiable 2): a trade with no R counts in
 * the trade count and money, never in an R or result figure.
 *
 * Proposed at 5D Checkpoint A (applied until Ikram decides):
 * - a trade's **day** is the day it closed (Q126 open); hour and minute slots use its **open** time;
 * - R-multiple bands: ≤ −2R, −2R to −1R, −1R to breakeven, breakeven, breakeven to 1R, 1R to 2R,
 *   2R to 3R, ≥ 3R, and No R; the breakeven band is each trade's own threshold;
 * - lots and risk % bands are the quartiles of your own trades (no fixed sizes);
 * - mood, sleep and confidence bands: 1–3, 4–6, 7–10, and Not recorded;
 * - hold-time bands: under 5 min, 5–15, 15–30, 30–60 min, 1–2 h, 2–4 h, over 4 h.
 */

import { DEFAULT_BREAKEVEN_R } from "../trade/r";
import { meanAmount, reportStats, type StatAmount } from "../stats/period";
import { tradeResult, type TradeResult } from "../stats/result";
import { RULES } from "../config/rules";
import { mondayOf, monthOf, MONTH_NAMES, weekdayOf } from "./dates";
import { netOf, tagsIn, type AnalyticsTrade } from "./trade";

export interface BucketDef {
  readonly key: string;
  readonly label: string;
  /** Shown even with no trades (e.g. Monday–Friday): a gap in a distribution is information. */
  readonly always?: boolean;
  /** The values a band holds (quartile bands), so a screen can format or mask them (lots are private, Q49). */
  readonly range?: { readonly lo: number; readonly hi: number };
}

export interface Bucket<T extends AnalyticsTrade = AnalyticsTrade> {
  readonly key: string;
  readonly label: string;
  /** The bucket of trades the key function couldn't place (No R, Not recorded, …). */
  readonly none: boolean;
  readonly range?: { readonly lo: number; readonly hi: number };
  readonly trades: number;
  readonly withR: number;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  /** Over trades with an R; null with none. */
  readonly winRatePct: number | null;
  readonly profitFactor: number | null;
  /** R sums the trades with an R; money and pips every trade. */
  readonly net: StatAmount;
  /** Expectancy: mean net R over the trades with an R (Q74); null with none. */
  readonly avgR: number | null;
  readonly avgWin: StatAmount | null;
  readonly avgLoss: StatAmount | null;
  /** Lots traded. */
  readonly volume: number;
  readonly rows: readonly T[];
}

export interface BucketOptions {
  readonly breakevenR?: number;
  /** A bucket, under this label, for trades the key function returns null for. */
  readonly noneLabel?: string;
}

function bucketOf<T extends AnalyticsTrade>(def: BucketDef, none: boolean, rows: readonly T[], breakevenR: number): Bucket<T> {
  const s = reportStats(rows, breakevenR);
  return {
    key: def.key,
    label: def.label,
    none,
    ...(def.range ? { range: def.range } : {}),
    trades: s.trades,
    withR: s.withR,
    wins: s.wins,
    breakevens: s.breakevens,
    losses: s.losses,
    winRatePct: s.winRatePct,
    profitFactor: s.profitFactor,
    net: s.net,
    avgR: s.expectancyR,
    avgWin: s.avgWin,
    avgLoss: s.avgLoss,
    volume: s.volume,
    rows,
  };
}

/**
 * Trades grouped by `keyOf`, in the order of `defs`. A bucket with no trades is dropped unless its
 * def says `always`; a key with no def is dropped (callers pass every def they can produce).
 */
export function bucketBy<T extends AnalyticsTrade>(
  trades: readonly T[],
  defs: readonly BucketDef[],
  keyOf: (t: T) => string | null,
  options: BucketOptions = {},
): Bucket<T>[] {
  const breakevenR = options.breakevenR ?? DEFAULT_BREAKEVEN_R;
  const groups = new Map<string, T[]>();
  const none: T[] = [];
  for (const t of trades) {
    const k = keyOf(t);
    if (k === null) none.push(t);
    else {
      const group = groups.get(k);
      if (group) group.push(t);
      else groups.set(k, [t]);
    }
  }
  const out = defs.flatMap((d) => {
    const rows = groups.get(d.key) ?? [];
    return rows.length || d.always ? [bucketOf(d, false, rows, breakevenR)] : [];
  });
  if (options.noneLabel !== undefined && none.length) out.push(bucketOf({ key: "none", label: options.noneLabel }, true, none, breakevenR));
  return out;
}

// ─── Day & Time ────────────────────────────────────────────────────────────────

export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
const pad = (n: number) => String(n).padStart(2, "0");
const sortedKeys = (keys: Iterable<string>) => [...new Set(keys)].sort();

/** Minutes from open to close. */
export const holdMinutes = (t: Pick<AnalyticsTrade, "openedAt" | "closedAt">) => (t.closedAt.getTime() - t.openedAt.getTime()) / 60_000;

export const HOLD_BANDS: readonly { readonly key: string; readonly label: string; readonly below: number }[] = [
  { key: "lt5", label: "Under 5 min", below: 5 },
  { key: "5-15", label: "5–15 min", below: 15 },
  { key: "15-30", label: "15–30 min", below: 30 },
  { key: "30-60", label: "30–60 min", below: 60 },
  { key: "1-2h", label: "1–2 h", below: 120 },
  { key: "2-4h", label: "2–4 h", below: 240 },
  { key: "gt4h", label: "Over 4 h", below: Infinity },
];

/** The hold band a trade falls in; a band's upper edge belongs to the next band. */
export const holdBandOf = (minutes: number) => HOLD_BANDS.find((b) => minutes < b.below)!.key;

export type SlotMinutes = 60 | 30 | 15 | 5;

/** The open-time slot ("08:30") of `size` minutes a trade falls in, in your zone. */
export function slotOf(t: Pick<AnalyticsTrade, "opened">, size: SlotMinutes): string {
  const m = Math.floor(t.opened.minute / size) * size;
  return `${pad(t.opened.hour)}:${pad(m)}`;
}

function slotLabel(key: string, size: SlotMinutes): string {
  const [h, m] = key.split(":").map(Number) as [number, number];
  const end = h * 60 + m + size;
  return `${key}–${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`;
}

export interface DayTimeBuckets<T extends AnalyticsTrade = AnalyticsTrade> {
  /** Monday–Friday always; Saturday and Sunday only when traded. By close day (Q126). */
  readonly weekday: readonly Bucket<T>[];
  readonly month: readonly Bucket<T>[];
  /** Monday weeks, by close day. */
  readonly week: readonly Bucket<T>[];
  /** Open-time slots, in your zone. */
  readonly hour: readonly Bucket<T>[];
  readonly slot30: readonly Bucket<T>[];
  readonly slot15: readonly Bucket<T>[];
  readonly slot5: readonly Bucket<T>[];
  readonly hold: readonly Bucket<T>[];
}

const shortDay = (key: string) => {
  const [, m, d] = key.split("-").map(Number) as [number, number, number];
  return `${d} ${MONTH_NAMES[m - 1]!.slice(0, 3)}`;
};

export function dayTimeBuckets<T extends AnalyticsTrade>(trades: readonly T[], options: { readonly breakevenR?: number } = {}): DayTimeBuckets<T> {
  const o = { breakevenR: options.breakevenR };
  // Every slot from the first traded to the last is shown, so a quiet stretch reads as a gap.
  const slots = (size: SlotMinutes) => {
    const used = sortedKeys(trades.map((t) => slotOf(t, size)));
    const toMin = (k: string) => Number(k.slice(0, 2)) * 60 + Number(k.slice(3, 5));
    const defs: BucketDef[] = [];
    if (used.length)
      for (let m = toMin(used[0]!); m <= toMin(used.at(-1)!); m += size) {
        const key = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
        defs.push({ key, label: slotLabel(key, size), always: true });
      }
    return bucketBy(trades, defs, (t) => slotOf(t, size), o);
  };
  return {
    weekday: bucketBy(trades, WEEKDAY_NAMES.map((label, i) => ({ key: String(i), label, always: i < 5 })), (t) => String(weekdayOf(t.day)), o),
    month: bucketBy(
      trades,
      sortedKeys(trades.map((t) => monthOf(t.day))).map((key) => ({ key, label: `${MONTH_NAMES[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}` })),
      (t) => monthOf(t.day),
      o,
    ),
    week: bucketBy(
      trades,
      sortedKeys(trades.map((t) => mondayOf(t.day))).map((key) => ({ key, label: `Week of ${shortDay(key)}` })),
      (t) => mondayOf(t.day),
      o,
    ),
    hour: slots(60),
    slot30: slots(30),
    slot15: slots(15),
    slot5: slots(5),
    hold: bucketBy(trades, HOLD_BANDS, (t) => holdBandOf(holdMinutes(t)), o),
  };
}

// ─── Symbols ───────────────────────────────────────────────────────────────────

/** One bucket per instrument, most traded first (ties by net R). */
export function symbolBuckets<T extends AnalyticsTrade>(trades: readonly T[], options: { readonly breakevenR?: number } = {}): Bucket<T>[] {
  const symbols = sortedKeys(trades.map((t) => t.symbol));
  const out = bucketBy(trades, symbols.map((key) => ({ key, label: key })), (t) => t.symbol, options);
  return out.sort((a, b) => b.trades - a.trades || b.net.r - a.net.r);
}

// ─── Risk ──────────────────────────────────────────────────────────────────────

/** Every band is shown, traded or not: an empty band is part of the distribution. */
export const R_BANDS: readonly BucketDef[] = [
  { key: "le-2", label: "−2R or worse", always: true },
  { key: "-2to-1", label: "−2R to −1R", always: true },
  { key: "-1tobe", label: "−1R to breakeven", always: true },
  { key: "be", label: "Breakeven", always: true },
  { key: "beto1", label: "Breakeven to 1R", always: true },
  { key: "1to2", label: "1R to 2R", always: true },
  { key: "2to3", label: "2R to 3R", always: true },
  { key: "ge3", label: "3R or better", always: true },
];

/**
 * A trade's R band. Edges: ≤ −2 | (−2, −1] | (−1, breakeven) | breakeven | (breakeven, 1) | [1, 2)
 * | [2, 3) | ≥ 3. Breakeven is the trade's own result (its account's threshold, boundary included).
 * Null with no R.
 */
export function rBandOf(r: number | null, breakevenR: number = DEFAULT_BREAKEVEN_R): string | null {
  const result = tradeResult(r, breakevenR);
  if (r === null || result === null) return null;
  if (result === "breakeven") return "be";
  if (result === "loss") return r <= -2 ? "le-2" : r <= -1 ? "-2to-1" : "-1tobe";
  return r < 1 ? "beto1" : r < 2 ? "1to2" : r < 3 ? "2to3" : "ge3";
}

/**
 * Quartile bands of a value over your own trades (lots, risk %). Thresholds are the values at ranks
 * ⌈n·k/4⌉ (k = 1…3), so equal values always share a band; a band left empty is dropped, so fewer
 * than four distinct values give fewer bands. Each band is labelled with the range it holds.
 */
export function quartileBuckets<T extends AnalyticsTrade>(
  trades: readonly T[],
  valueOf: (t: T) => number | null,
  format: (v: number) => string,
  options: BucketOptions = {},
): Bucket<T>[] {
  const values = trades.flatMap((t) => {
    const v = valueOf(t);
    return v === null || !Number.isFinite(v) ? [] : [v];
  });
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const cuts = n ? [1, 2, 3].map((k) => sorted[Math.max(0, Math.ceil((n * k) / 4) - 1)]!) : [];
  const bandOf = (v: number) => {
    const i = cuts.findIndex((c) => v <= c);
    return i === -1 ? 3 : i;
  };
  const defs: BucketDef[] = [];
  for (let i = 0; i < 4; i++) {
    const inBand = sorted.filter((v) => bandOf(v) === i);
    if (!inBand.length) continue;
    const lo = inBand[0]!;
    const hi = inBand.at(-1)!;
    defs.push({ key: String(i), label: lo === hi ? format(lo) : `${format(lo)}–${format(hi)}`, range: { lo, hi } });
  }
  return bucketBy(
    trades,
    defs,
    (t) => {
      const v = valueOf(t);
      return v === null || !Number.isFinite(v) ? null : String(bandOf(v));
    },
    options,
  );
}

export interface RiskCheck {
  /** The trade's planned risk, % of the balance before it; null when unknown. */
  readonly riskPct: number | null;
  /** The cap in force on the trade (the grade's snapshot, Q121); null with none. */
  readonly capPct: number | null;
}

export interface RiskAdherence<T extends AnalyticsTrade = AnalyticsTrade> {
  /** Risk known and a cap in force. */
  readonly checked: number;
  /** Above the cap (Q120: a warning that made the verdict Rule break, never a block). Exactly on the cap is within it. */
  readonly above: Bucket<T> | null;
  readonly within: Bucket<T> | null;
  /** Risk or cap unknown, so not checked. */
  readonly unchecked: number;
}

/**
 * Risk bands against the cap each trade was checked on (proposed at 5D Checkpoint A): planned risk as
 * a share of its own cap, so the bands mean the same whatever the cap. Exactly on the cap is within it.
 */
export const CAP_BANDS: readonly BucketDef[] = [
  { key: "lt50", label: "Under half your cap", always: true },
  { key: "50to90", label: "Half to 90% of your cap", always: true },
  { key: "90to100", label: "90% of your cap to the cap", always: true },
  { key: "above", label: "Above your cap", always: true },
];

export function capBandOf(c: RiskCheck | null): string | null {
  if (!c || c.riskPct === null || c.capPct === null || !(c.capPct > 0)) return null;
  const share = c.riskPct / c.capPct;
  if (c.riskPct - c.capPct > 1e-9) return "above";
  return share < 0.5 ? "lt50" : share < 0.9 ? "50to90" : "90to100";
}

export function riskAdherence<T extends AnalyticsTrade>(trades: readonly T[], checkOf: (t: T) => RiskCheck | null, options: { readonly breakevenR?: number } = {}): RiskAdherence<T> {
  const breakevenR = options.breakevenR ?? DEFAULT_BREAKEVEN_R;
  const above: T[] = [];
  const within: T[] = [];
  let unchecked = 0;
  for (const t of trades) {
    const c = checkOf(t);
    if (!c || c.riskPct === null || c.capPct === null) unchecked++;
    // Floating-point noise on an exact cap is within it.
    else if (c.riskPct - c.capPct > 1e-9) above.push(t);
    else within.push(t);
  }
  return {
    checked: above.length + within.length,
    above: above.length ? bucketOf({ key: "above", label: "Above your risk cap" }, false, above, breakevenR) : null,
    within: within.length ? bucketOf({ key: "within", label: "Within your risk cap" }, false, within, breakevenR) : null,
    unchecked,
  };
}

/** Days whose worst realised dip went past the daily stop (−2.00% exactly is within it, Q64). */
export function daysPastStop<D extends { readonly day: string; readonly pct: number }>(days: readonly D[], dailyStopPct: number | null): { readonly decided: number; readonly past: readonly D[] } | null {
  if (dailyStopPct === null) return null;
  return { decided: days.length, past: days.filter((d) => d.pct < -Math.abs(dailyStopPct) - 1e-9) };
}

// ─── Wins vs Losses ────────────────────────────────────────────────────────────

export interface Share {
  readonly label: string;
  readonly trades: number;
  /** Of the side's trades. */
  readonly pct: number;
}

export interface ResultSide<T extends AnalyticsTrade = AnalyticsTrade> {
  readonly result: TradeResult;
  readonly trades: readonly T[];
  readonly net: StatAmount;
  readonly avg: StatAmount | null;
  readonly avgHoldMin: number | null;
  readonly avgLots: number | null;
  readonly avgPlannedR: number | null;
  readonly plannedRTrades: number;
  readonly bySession: readonly Share[];
  readonly byWindow: readonly Share[];
  readonly byModel: readonly Share[];
  readonly byWeekday: readonly Share[];
  /** The side's most frequent Mistakes tags, most first (at most 3). */
  readonly topMistakes: readonly Share[];
}

export interface WinsVsLosses<T extends AnalyticsTrade = AnalyticsTrade> {
  readonly win: ResultSide<T>;
  readonly breakeven: ResultSide<T>;
  readonly loss: ResultSide<T>;
  /** Trades with no R: no result, so on no side. */
  readonly noR: number;
}

export interface WinsVsLossesOptions<T extends AnalyticsTrade> {
  readonly breakevenR?: number;
  /** The Mistakes category's id; with none, no mistake shares. */
  readonly mistakesCategory?: string;
  /** A trade's model as shown; by default its model, "No model" without one, "Discretionary" when flagged. */
  readonly modelLabelOf?: (t: T) => string;
  readonly noneLabel?: string;
}

const meanOf = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function shares<T>(rows: readonly T[], labelsOf: (t: T) => readonly string[], limit?: number): Share[] {
  const counts = new Map<string, number>();
  for (const t of rows) for (const l of new Set(labelsOf(t))) counts.set(l, (counts.get(l) ?? 0) + 1);
  const out = [...counts.entries()]
    .map(([label, trades]) => ({ label, trades, pct: rows.length ? (trades / rows.length) * 100 : 0 }))
    .sort((a, b) => b.trades - a.trades || a.label.localeCompare(b.label));
  return limit === undefined ? out : out.slice(0, limit);
}

/**
 * Wins vs Losses (proposed at 5D Checkpoint A; feature-parity names it only): the same figures for
 * the winners, the breakevens and the losers, each decided on net R with the trade's own breakeven.
 * A trade with no R has no result and sits on no side (counted in `noR`).
 */
export function winsVsLosses<T extends AnalyticsTrade>(trades: readonly T[], options: WinsVsLossesOptions<T> = {}): WinsVsLosses<T> {
  const breakevenR = options.breakevenR ?? DEFAULT_BREAKEVEN_R;
  const none = options.noneLabel ?? "None";
  const modelOf = options.modelLabelOf ?? ((t: T) => (t.discretionary ? "Discretionary" : (t.model ?? "No model")));
  const side = (result: TradeResult): ResultSide<T> => {
    const rows = trades.filter((t) => tradeResult(t.r, t.breakevenR ?? breakevenR) === result);
    const planned = rows.flatMap((t) => (t.plannedR === null || t.plannedR === undefined ? [] : [t.plannedR]));
    const nets = rows.map(netOf);
    return {
      result,
      trades: rows,
      net: nets.reduce((a, x) => ({ r: a.r + x.r, money: a.money + x.money, pips: a.pips + x.pips }), { r: 0, money: 0, pips: 0 }),
      avg: meanAmount(nets),
      avgHoldMin: meanOf(rows.map(holdMinutes)),
      avgLots: meanOf(rows.map((t) => t.lots)),
      avgPlannedR: meanOf(planned),
      plannedRTrades: planned.length,
      bySession: shares(rows, (t) => [t.session ?? none]),
      byWindow: shares(rows, (t) => [t.window ?? none]),
      byModel: shares(rows, (t) => [modelOf(t)]),
      byWeekday: shares(rows, (t) => [WEEKDAY_NAMES[weekdayOf(t.day)]!]),
      topMistakes: options.mistakesCategory ? shares(rows, (t) => tagsIn(t, options.mistakesCategory!), 3) : [],
    };
  };
  return { win: side("win"), breakeven: side("breakeven"), loss: side("loss"), noR: trades.filter((t) => t.r === null).length };
}

// ─── Mood & psychology ─────────────────────────────────────────────────────────

export const SCORE_BANDS: readonly BucketDef[] = [
  { key: "low", label: "1–3" },
  { key: "mid", label: "4–6" },
  { key: "high", label: "7–10" },
];

/** A 1–10 score's band; null when not recorded or out of range. */
export function scoreBandOf(score: number | null | undefined): string | null {
  if (score === null || score === undefined || !Number.isInteger(score) || score < 1 || score > 10) return null;
  return score <= 3 ? "low" : score <= 6 ? "mid" : "high";
}

export interface PsychologyInput {
  /** The trade's day's pre-session scores (one journal per day) and the grade's emotion. */
  readonly mood: number | null;
  readonly sleep: number | null;
  readonly confidence: number | null;
  readonly emotion: string | null;
}

export interface PsychologyBuckets<T extends AnalyticsTrade = AnalyticsTrade> {
  readonly mood: readonly Bucket<T>[];
  readonly sleep: readonly Bucket<T>[];
  readonly confidence: readonly Bucket<T>[];
  /** In the order of the emotion list (positive, then negative). */
  readonly emotion: readonly Bucket<T>[];
  /** Trades with at least one score or an emotion recorded. */
  readonly recorded: number;
}

export const EMOTIONS: readonly string[] = [...RULES.emotions.value.positive, ...RULES.emotions.value.negative];

export function psychologyBuckets<T extends AnalyticsTrade>(
  trades: readonly T[],
  inputOf: (t: T) => PsychologyInput,
  options: { readonly breakevenR?: number } = {},
): PsychologyBuckets<T> {
  const o = { breakevenR: options.breakevenR, noneLabel: "Not recorded" };
  const score = (pick: (p: PsychologyInput) => number | null) => bucketBy(trades, SCORE_BANDS, (t) => scoreBandOf(pick(inputOf(t))), o);
  return {
    mood: score((p) => p.mood),
    sleep: score((p) => p.sleep),
    confidence: score((p) => p.confidence),
    emotion: bucketBy(
      trades,
      EMOTIONS.map((e) => ({ key: e, label: e })),
      (t) => {
        const e = inputOf(t).emotion;
        return e && EMOTIONS.includes(e) ? e : null;
      },
      o,
    ),
    recorded: trades.filter((t) => {
      const p = inputOf(t);
      return scoreBandOf(p.mood) !== null || scoreBandOf(p.sleep) !== null || scoreBandOf(p.confidence) !== null || (p.emotion !== null && EMOTIONS.includes(p.emotion));
    }).length,
  };
}
