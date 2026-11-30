/**
 * The insights engine (Phase 5E). Pure: closed trades in, insights out. Computed on read, never stored.
 *
 * - **History, not the filtered set.** Every comparison with "your average" reads the user's closed
 *   live trades in the `baselineDays` before the trade's (or the day's) own day, from `ctx.history`.
 *   So an insight never changes when the view is filtered. With fewer than `baselineMinTrades` such
 *   trades the comparison insights are skipped (not enough history).
 * - **Days** are close days in the user's zone (`AnalyticsTrade.day`, Q126 applied), and a day insight
 *   reads every history trade that closed that day, whatever the filter.
 * - **R:** each trade's result uses its own breakeven band; a trade with no R never enters an R rule.
 */

import { DEFAULT_BREAKEVEN_R } from "../../trade/r";
import { dayResult, tradeResult, type TradeResult } from "../../stats/result";
import { addDays } from "../dates";
import type { AnalyticsTrade } from "../trade";
import { INSIGHT_THRESHOLDS, INSIGHTS, type InsightKey, type InsightLevel, type InsightThresholds, type InsightTone } from "./catalogue";

export interface InsightFill {
  readonly at: Date;
  readonly side: "entry" | "exit";
  readonly lots: number;
  /** An exit's gross P&L in account currency; null on an entry. */
  readonly gross: number | null;
}

export interface InsightTrade extends AnalyticsTrade {
  /** The trade's fills, in time order. */
  readonly fills: readonly InsightFill[];
  /**
   * Typed MAE / MFE as distances in R of the stop distance (price only, ≥ 0); null when not typed or
   * when the trade has no stop. Core `excursionInR` turns prices into these.
   */
  readonly excursionR: { readonly mae: number; readonly mfe: number } | null;
}

export interface InsightContext {
  /** Every closed live trade of the user that an average may read (the trades analysed included). */
  readonly history: readonly InsightTrade[];
  /** The user's daily stop, % of the day's starting balance, ≤ 0; null when it is off. */
  readonly dailyStopPct: number | null;
  /** Balance before each day's first trade, by day key; a day missing here skips Deep in drawdown. */
  readonly dayStartBalance?: ReadonlyMap<string, number>;
  /** Progress Tracker's perfect days (day keys). Absent: Perfect day is not computed. */
  readonly perfectDays?: ReadonlySet<string>;
  readonly thresholds?: InsightThresholds;
}

export interface Insight {
  readonly key: InsightKey;
  readonly level: InsightLevel;
  readonly tone: InsightTone;
  /** Close day, `YYYY-MM-DD`. */
  readonly day: string;
  /** The trade it is about: its own trade, or for a day insight the trade that set it off (else null). */
  readonly tradeId: string | null;
  /** The numbers behind it, for its sentence. */
  readonly facts: Readonly<Record<string, number>>;
}

/** MAE / MFE prices as distances in R of the stop distance; null with no usable stop. */
export function excursionInR(p: { readonly direction: "long" | "short"; readonly entry: number; readonly stop: number; readonly mae: number; readonly mfe: number }): { mae: number; mfe: number } | null {
  const distance = Math.abs(p.entry - p.stop);
  if (!(distance > 0)) return null;
  const sign = p.direction === "long" ? 1 : -1;
  return { mae: Math.max(0, (sign * (p.entry - p.mae)) / distance), mfe: Math.max(0, (sign * (p.mfe - p.entry)) / distance) };
}

const MIN = 60_000;
const holdMin = (t: AnalyticsTrade) => (t.closedAt.getTime() - t.openedAt.getTime()) / MIN;
const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const resultOf = (t: AnalyticsTrade): TradeResult | null => tradeResult(t.r, t.breakevenR ?? DEFAULT_BREAKEVEN_R);
const grossR = (t: AnalyticsTrade) => (t.risk ? t.gross / t.risk : null);
const byClose = (a: AnalyticsTrade, b: AnalyticsTrade) => a.closedAt.getTime() - b.closedAt.getTime() || a.openedAt.getTime() - b.openedAt.getTime();
const byOpen = (a: AnalyticsTrade, b: AnalyticsTrade) => a.openedAt.getTime() - b.openedAt.getTime() || a.closedAt.getTime() - b.closedAt.getTime();

export interface Baseline {
  readonly trades: number;
  readonly averageHoldMin: number;
  readonly averageWinnerHoldMin: number | null;
  readonly averageLots: number;
  readonly averageWinR: number | null;
  /** Your average win in gross R (before costs), to meet a typed MFE, which is a price distance. */
  readonly averageWinGrossR: number | null;
  /** Average and standard deviation of trades per trading day (days with a closed trade). */
  readonly tradesPerDay: number;
  readonly tradesPerDaySd: number;
}

/** Your averages over the `baselineDays` before `day` (that day not included); null below the minimum. */
export function baselineFor(day: string, history: readonly AnalyticsTrade[], th: InsightThresholds = INSIGHT_THRESHOLDS): Baseline | null {
  const from = addDays(day, -th.baselineDays);
  const ts = history.filter((t) => t.day >= from && t.day < day);
  if (ts.length < th.baselineMinTrades) return null;
  const wins = ts.filter((t) => resultOf(t) === "win");
  const perDay = new Map<string, number>();
  for (const t of ts) perDay.set(t.day, (perDay.get(t.day) ?? 0) + 1);
  const counts = [...perDay.values()];
  const avg = mean(counts)!;
  return {
    trades: ts.length,
    averageHoldMin: mean(ts.map(holdMin))!,
    averageWinnerHoldMin: mean(wins.map(holdMin)),
    averageLots: mean(ts.map((t) => t.lots))!,
    averageWinR: mean(wins.map((t) => t.r!)),
    averageWinGrossR: mean(wins.flatMap((t) => (grossR(t) === null ? [] : [grossR(t)!]))),
    tradesPerDay: avg,
    tradesPerDaySd: Math.sqrt(mean(counts.map((c) => (c - avg) ** 2))!),
  };
}

function make(key: InsightKey, day: string, tradeId: string | null, facts: Record<string, number>): Insight {
  const m = INSIGHTS[key];
  return { key, level: m.level, tone: m.tone, day, tradeId, facts };
}

/** Trade-level insights for one trade. `previous` is the user's trade that closed last before it opened. */
export function tradeInsights(t: InsightTrade, base: Baseline | null, previous: AnalyticsTrade | null, th: InsightThresholds = INSIGHT_THRESHOLDS): Insight[] {
  const out: Insight[] = [];
  const add = (key: InsightKey, facts: Record<string, number> = {}) => out.push(make(key, t.day, t.id, facts));
  const hold = holdMin(t);
  const result = resultOf(t);

  if (base) {
    if (hold >= th.holdMultiple * base.averageHoldMin) add("exceeded-average-hold", { holdMin: hold, averageMin: base.averageHoldMin, multiple: hold / base.averageHoldMin });
    if (result === "loss" && base.averageWinnerHoldMin !== null && hold >= th.loserHoldMultiple * base.averageWinnerHoldMin) {
      add("held-loser-long", { holdMin: hold, averageWinnerMin: base.averageWinnerHoldMin, multiple: hold / base.averageWinnerHoldMin });
    }
    const ratio = t.lots / base.averageLots;
    if (ratio >= th.volumeHigh || ratio <= th.volumeLow) add("unusual-volume", { lots: t.lots, averageLots: base.averageLots, multiple: ratio });
  }

  if (result === "loss" && previous && resultOf(previous) === "loss") {
    const gap = (t.openedAt.getTime() - previous.closedAt.getTime()) / MIN;
    if (gap >= 0 && gap <= th.lossGapMin) add("loss-streak-short-gap", { gapMin: gap });
  }

  const entries = t.fills.filter((f) => f.side === "entry").length;
  const exits = t.fills.filter((f) => f.side === "exit").length;
  if (entries > 1) add("scale-in", { entries });
  if (exits > 1) add("scale-out", { exits });

  const ex = t.excursionR;
  if (ex && t.r !== null) {
    const g = grossR(t);
    // Gross with gross: MFE is a price distance, so it meets your average win and this trade before costs.
    if (base?.averageWinGrossR != null && g !== null && ex.mfe > base.averageWinGrossR && g < base.averageWinGrossR) {
      add("peak-above-average-win", { mfeR: ex.mfe, averageWinR: base.averageWinGrossR, r: g });
    }
    if (result === "win" && g !== null && ex.mfe > 0 && g < th.captureMin * ex.mfe) add("maximise-profit", { grossR: g, mfeR: ex.mfe, captured: g / ex.mfe });
    if (ex.mae <= 1e-9) add("no-drawdown");
    else if (result === "win" && ex.mae > t.r) add("drawdown-exceeds-profit", { maeR: ex.mae, r: t.r });
    else if (result === "win" && ex.mae <= th.maeShareOfProfit * t.r) add("drawdown-vs-profit-positive", { maeR: ex.mae, r: t.r });
  }
  return out;
}

/**
 * Realised net after each fill of the day's trades, in time order: half the commission at entry,
 * half with each exit's lots (Q47), the swap with the last exit, so the last point is the day's net.
 * `r` adds only the trades with an R (a trade with no R never enters an R rule); null when none has one.
 */
function dayPath(trades: readonly InsightTrade[]): { at: number; money: number; r: number | null; exit: boolean }[] {
  const events: { at: number; money: number; r: number; exit: boolean }[] = [];
  for (const t of trades) {
    const half = t.commission / 2;
    const lastExit = t.fills.reduce((idx, f, i) => (f.side === "exit" ? i : idx), -1);
    t.fills.forEach((f, i) => {
      const money = f.side === "entry" ? -half * (f.lots / t.lots) : (f.gross ?? 0) - half * (f.lots / t.lots) - (i === lastExit ? t.swap : 0);
      events.push({ at: f.at.getTime(), money, r: t.risk ? money / t.risk : 0, exit: f.side === "exit" });
    });
  }
  events.sort((a, b) => a.at - b.at || Number(a.exit) - Number(b.exit));
  const anyR = trades.some((t) => t.risk);
  let money = 0;
  let r = 0;
  return events.map((e) => {
    money += e.money;
    r += e.r;
    return { at: e.at, money, r: anyR ? r : null, exit: e.exit };
  });
}

const signChanges = (xs: readonly number[]) => {
  let last = 0;
  let n = 0;
  for (const x of xs) {
    const s = Math.sign(x);
    if (s === 0) continue;
    if (last !== 0 && s !== last) n++;
    last = s;
  }
  return n;
};

/** Day-level insights for one close day, from every trade that closed that day. */
export function dayInsights(day: string, dayTrades: readonly InsightTrade[], base: Baseline | null, ctx: InsightContext): Insight[] {
  const th = ctx.thresholds ?? INSIGHT_THRESHOLDS;
  const out: Insight[] = [];
  const add = (key: InsightKey, facts: Record<string, number> = {}, tradeId: string | null = null) => out.push(make(key, day, tradeId, facts));
  if (!dayTrades.length) return out;
  const trades = [...dayTrades].sort(byOpen);
  const results = trades.map(resultOf);

  const winRs = trades.filter((_, i) => results[i] === "win").map((t) => t.r!);
  const lossRs = trades.filter((_, i) => results[i] === "loss").map((t) => -t.r!);
  if (winRs.length && lossRs.length && mean(lossRs)! > mean(winRs)!) add("average-loss-exceeds-average-win", { averageWinR: mean(winRs)!, averageLossR: mean(lossRs)! });

  const path = dayPath(trades);
  const start = ctx.dayStartBalance?.get(day);
  if (ctx.dailyStopPct !== null && ctx.dailyStopPct < 0 && start && start > 0) {
    const worstPct = (Math.min(0, ...path.map((p) => p.money)) / start) * 100;
    if (worstPct <= th.deepDrawdownShare * ctx.dailyStopPct) add("deep-in-drawdown", { worstPct, dailyStopPct: ctx.dailyStopPct, share: worstPct / ctx.dailyStopPct });
  }

  const exitPoints = path.filter((p) => p.exit);
  const crossings = signChanges(exitPoints.map((p) => p.money));
  if (crossings >= th.flipFlopCrossings) {
    // How the day ended: its result on summed net R with the band its trades share (Q46), else the
    // money's sign with no R at all. A breakeven day is neither red nor green.
    const rs = trades.map((t) => t.r);
    const bands = [...new Set(trades.map((t) => t.breakevenR ?? DEFAULT_BREAKEVEN_R))];
    const money = exitPoints.at(-1)?.money ?? 0;
    const ended = rs.some((r) => r !== null) ? dayResult(rs, bands.length === 1 ? bands[0] : DEFAULT_BREAKEVEN_R) : money < 0 ? "loss" : money > 0 ? "win" : "breakeven";
    if (ended === "loss") add("flip-flop-red", { crossings });
    else if (ended === "win") add("flip-flop-green", { crossings });
  }

  if (exitPoints.length && exitPoints.every((p) => p.r !== null)) {
    const peak = Math.max(...exitPoints.map((p) => p.r!));
    const end = exitPoints.at(-1)!.r!;
    if (peak >= th.peakMinR && peak - end >= th.giveBackShare * peak) add("gave-back-peak", { peakR: peak, closeR: end, givenBack: (peak - end) / peak });
  }

  if (base) {
    const avgLots = mean(trades.map((t) => t.lots))!;
    if (avgLots >= th.convictionMultiple * base.averageLots) add("high-conviction", { averageLots: avgLots, baselineLots: base.averageLots, multiple: avgLots / base.averageLots });
    const n = trades.length;
    if (n >= th.overtradingMultiple * base.tradesPerDay && n > base.tradesPerDay) add("overtrading", { trades: n, average: base.tradesPerDay, multiple: n / base.tradesPerDay });
    else if ((n > base.tradesPerDay && n >= base.tradesPerDay + th.unusualSd * base.tradesPerDaySd && base.tradesPerDaySd > 0) || (n === 1 && base.tradesPerDay >= th.unusualLowAverage)) {
      add("unusual-trade-count", { trades: n, average: base.tradesPerDay });
    }
    if (base.averageWinnerHoldMin !== null) {
      const patient = trades.find((t, i) => {
        const g = grossR(t);
        return results[i] === "win" && t.plannedR != null && g !== null && g >= t.plannedR - 1e-9 && holdMin(t) >= base.averageWinnerHoldMin!;
      });
      if (patient) add("patience-paid-off", { holdMin: holdMin(patient), averageWinnerMin: base.averageWinnerHoldMin, plannedR: patient.plannedR! }, patient.id);
    }
  }

  // The next trade opened after a win had closed (one opened while the win was still open couldn't know it won).
  for (let i = 0; i < trades.length; i++) {
    if (results[i] !== "win") continue;
    const win = trades[i]!;
    const next = trades.find((t) => t !== win && t.openedAt.getTime() >= win.closedAt.getTime());
    if (next && next.lots >= th.sizeUpAfterWin * win.lots) {
      add("overconfidence", { lots: next.lots, previousLots: win.lots, multiple: next.lots / win.lots }, next.id);
      break;
    }
  }

  const losses = trades.filter((_, i) => results[i] === "loss");
  const revenge = trades.find((t) =>
    losses.some((l) => l !== t && l.lots < t.lots && t.openedAt >= l.closedAt && (t.openedAt.getTime() - l.closedAt.getTime()) / MIN <= th.revengeGapMin),
  );
  if (revenge) add("revenge-cycle", { lots: revenge.lots }, revenge.id);

  const lossCloses = [...losses].sort(byClose).map((t) => t.closedAt.getTime());
  for (let i = 0; i + th.tiltLosses - 1 < lossCloses.length; i++) {
    const span = (lossCloses[i + th.tiltLosses - 1]! - lossCloses[i]!) / MIN;
    if (span <= th.tiltWindowMin) {
      add("tilt-session", { losses: th.tiltLosses, spanMin: span });
      break;
    }
  }

  if (ctx.perfectDays?.has(day)) add("perfect-day");

  const typed = trades.filter((t, i) => results[i] === "win" && t.excursionR && t.excursionR.mfe > 0 && grossR(t) !== null);
  if (typed.length) {
    const kept = typed.reduce((a, t) => a + grossR(t)!, 0);
    const available = typed.reduce((a, t) => a + t.excursionR!.mfe, 0);
    const share = kept / available;
    if (share < th.dayCaptureLow) add("low-efficiency", { captured: share, trades: typed.length });
    else if (share < th.dayCaptureMin) add("left-money-on-table", { captured: share, trades: typed.length });
  }
  return out;
}

/**
 * Insights for `trades` (each its own trade-level insights) and for every close day they fall on
 * (the whole day, from `ctx.history`). Trade insights first, by close time; then day insights by day.
 */
export function insightsFor(trades: readonly InsightTrade[], ctx: InsightContext): Insight[] {
  const th = ctx.thresholds ?? INSIGHT_THRESHOLDS;
  const ids = new Set(ctx.history.map((t) => t.id));
  const history = [...ctx.history, ...trades.filter((t) => !ids.has(t.id))].sort(byClose);
  const bases = new Map<string, Baseline | null>();
  const baseOf = (day: string) => {
    if (!bases.has(day)) bases.set(day, baselineFor(day, history, th));
    return bases.get(day)!;
  };

  const out: Insight[] = [];
  for (const t of [...trades].sort(byClose)) {
    let previous: InsightTrade | null = null;
    for (const h of history) {
      if (h.closedAt.getTime() > t.openedAt.getTime()) break;
      if (h.id !== t.id) previous = h;
    }
    out.push(...tradeInsights(t, baseOf(t.day), previous, th));
  }
  const days = [...new Set(trades.map((t) => t.day))].sort();
  for (const day of days) out.push(...dayInsights(day, history.filter((t) => t.day === day), baseOf(day), ctx));
  return out;
}

/** The insights that touch a trade: its own, and its day's. */
export const insightsOfTrade = (all: readonly Insight[], trade: Pick<AnalyticsTrade, "id" | "day">): Insight[] =>
  all.filter((i) => (i.level === "trade" ? i.tradeId === trade.id : i.day === trade.day));

/** Counts per insight, most frequent first (ties in catalogue order). */
export function insightCounts(all: readonly Insight[]): { key: InsightKey; count: number }[] {
  const order = Object.keys(INSIGHTS) as InsightKey[];
  const counts = new Map<InsightKey, number>();
  for (const i of all) counts.set(i.key, (counts.get(i.key) ?? 0) + 1);
  return [...counts].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || order.indexOf(a.key) - order.indexOf(b.key));
}
