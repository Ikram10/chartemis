import { TAXONOMY } from "@chartemis/core";
import { resultOf, type TradeResult } from "@/components/result-badge";
import { sumAmounts, type Amount } from "@/lib/view-mode";
import { amountOf, STARTING_BALANCE, type FixtureTrade } from "./fixtures";
import { FIXTURE_TODAY, JOURNALED_NO_TRADE_DAYS } from "./system-data";
import { disciplineScore, periodStats, TRADE_ROWS, tradingDays, tradingWeeks, type PeriodStats, type TradeRow } from "./trades-data";
import { LAB_SETTINGS } from "./trading-settings";

/**
 * Reports lab data (design-direction §2.8) from the fixture month. Every formula is from
 * feature-parity.md "Metric definitions"; R is net of costs; win, loss and breakeven are decided
 * on unrounded net R (±0.1R); sums stay unrounded until display. Ratios are in R.
 */

const ZERO: Amount = { r: 0, usd: 0, pips: 0 };
const avgAmount = (list: readonly Amount[]): Amount => {
  if (!list.length) return ZERO;
  const s = sumAmounts(list);
  return { r: s.r / list.length, usd: s.usd / list.length, pips: s.pips / list.length };
};
const isWin = (t: FixtureTrade) => resultOf(t.r) === "win";
const isLoss = (t: FixtureTrade) => resultOf(t.r) === "loss";

/* ------------------------------------------------------------------ Month stats ------------------------------------------------------------------ */

export interface ReportStats extends PeriodStats {
  readonly avgWin: Amount;
  /** Negative. */
  readonly avgLoss: Amount;
  readonly avgTrade: Amount;
  /** Ikram, 23 Nov 2026 (Q74): sum(net R) ÷ closed trades with an R, breakevens and all costs included. */
  readonly expectancyR: number | null;
  /** Closed trades in the expectancy: a No stop trade has no R, so it is left out, never counted as 0R. */
  readonly expectancyTrades: number;
  /** Average winning trade ÷ |average losing trade|, in R. */
  readonly avgWinLossRatio: number | null;
  readonly largestWin: FixtureTrade | null;
  readonly largestLoss: FixtureTrade | null;
  readonly maxConsecutiveWins: number;
  readonly maxConsecutiveLosses: number;
  readonly longWinRatePct: number | null;
  readonly shortWinRatePct: number | null;
  readonly longs: number;
  readonly shorts: number;
  /** Minutes. */
  readonly avgHold: { readonly all: number; readonly winners: number | null; readonly losers: number | null; readonly breakevens: number | null };
  readonly longestHoldMin: number;
  /** Mean of the trades' planned R (gross reward ÷ stop distance), over trades with a stop; null when none has one. */
  readonly avgPlannedR: number | null;
  readonly plannedRTrades: number;
  readonly avgRealizedR: number | null;
}

/**
 * Longest run of `want` results in order. A breakeven neither extends nor breaks the run
 * (Ikram, 19 Nov 2026, feature-parity "Streaks").
 */
export function longestStreak(results: readonly TradeResult[], want: "win" | "loss"): number {
  let best = 0;
  let run = 0;
  for (const r of results) {
    if (r === "breakeven") continue;
    run = r === want ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** The sample mean of net R over closed trades (Q74). `null` is a trade with no R (No stop), which is left out. */
export function netRMean(netRs: readonly (number | null)[]): { readonly value: number | null; readonly trades: number } {
  const known = netRs.filter((r): r is number => r !== null);
  return { value: mean(known), trades: known.length };
}

export function reportStats(rows: readonly TradeRow[] = TRADE_ROWS): ReportStats {
  const trades = rows.map((r) => r.fixture);
  const base = periodStats(trades);
  const wins = trades.filter(isWin);
  const losses = trades.filter(isLoss);
  const avgWin = avgAmount(wins.map(amountOf));
  const avgLoss = avgAmount(losses.map(amountOf));
  const realized = netRMean(rows.map((r) => (r.page.rResult.kind === "ok" ? r.fixture.r : null)));
  const longs = trades.filter((t) => t.direction === "Long");
  const shorts = trades.filter((t) => t.direction === "Short");
  const byR = [...trades].sort((a, b) => b.r - a.r);
  return {
    ...base,
    avgWin,
    avgLoss,
    avgTrade: avgAmount(trades.map(amountOf)),
    expectancyR: realized.value,
    expectancyTrades: realized.trades,
    avgWinLossRatio: losses.length && wins.length ? avgWin.r / Math.abs(avgLoss.r) : null,
    largestWin: wins.length ? byR[0]! : null,
    largestLoss: losses.length ? byR.at(-1)! : null,
    maxConsecutiveWins: longestStreak(trades.map((t) => resultOf(t.r)), "win"),
    maxConsecutiveLosses: longestStreak(trades.map((t) => resultOf(t.r)), "loss"),
    longWinRatePct: longs.length ? (longs.filter(isWin).length / longs.length) * 100 : null,
    shortWinRatePct: shorts.length ? (shorts.filter(isWin).length / shorts.length) * 100 : null,
    longs: longs.length,
    shorts: shorts.length,
    avgHold: {
      all: mean(trades.map((t) => t.durationMin)) ?? 0,
      winners: mean(wins.map((t) => t.durationMin)),
      losers: mean(losses.map((t) => t.durationMin)),
      breakevens: mean(trades.filter((t) => resultOf(t.r) === "breakeven").map((t) => t.durationMin)),
    },
    longestHoldMin: Math.max(0, ...trades.map((t) => t.durationMin)),
    // No stop, no planned R (design-direction §3): such trades are left out, never counted as 0.
    avgPlannedR: mean(rows.flatMap((r) => (r.page.plannedR === null ? [] : [r.page.plannedR]))),
    plannedRTrades: rows.filter((r) => r.page.plannedR !== null).length,
    avgRealizedR: realized.value,
  };
}

/* ------------------------------------------------------------------- Day stats ------------------------------------------------------------------- */

/** A day's result from its trades' net R: breakeven when the sum is within ±0.1R, boundary included (Ikram, 19 Nov 2026). */
export const dayResult = (netRs: readonly number[]): TradeResult => resultOf(netRs.reduce((a, b) => a + b, 0));

/**
 * Longest run of winning or losing days over calendar days, oldest first. Each entry is that
 * day's trades' net R; an empty entry is a day with no trades, which is skipped (neither breaks
 * nor extends). A breakeven day (summed net within ±0.1R) is skipped too (Ikram, 19 Nov 2026).
 */
export function longestDayStreak(days: readonly (readonly number[])[], want: "win" | "loss"): number {
  return longestStreak(
    days.filter((d) => d.length > 0).map(dayResult),
    want,
  );
}

/** The fixture month's calendar days from the first trade to today, each with its trades' net R. */
export function calendarDayRs(): number[][] {
  const out: number[][] = [];
  for (let dom = 2; dom <= 19; dom++) out.push(TRADE_ROWS.filter((r) => Number(r.fixture.day.split(" ")[0]) === dom).map((r) => r.fixture.r));
  return out;
}

export interface DayStats {
  readonly tradingDays: number;
  readonly winningDays: number;
  readonly losingDays: number;
  readonly breakevenDays: number;
  /** Days with a journal entry, trading or not (fixtures.md: 2–18 Nov and the no-trade 4 and 10 Nov). */
  readonly loggedDays: number;
  readonly dayWinRatePct: number;
  readonly maxConsecutiveWinningDays: number;
  readonly maxConsecutiveLosingDays: number;
  readonly avgDay: Amount;
  readonly avgWinningDay: Amount | null;
  readonly avgLosingDay: Amount | null;
  readonly bestDay: { readonly day: string; readonly net: Amount };
  readonly worstDay: { readonly day: string; readonly net: Amount };
  /** Lots per trading day. */
  readonly avgDailyVolume: number;
}

export function dayStats(): DayStats {
  const days = [...tradingDays()].reverse(); // oldest first, for the runs
  // Runs over calendar days: a breakeven day or a day with no trades neither extends nor breaks a run (Ikram, 19 Nov 2026).
  const run = (want: "win" | "loss") => longestDayStreak(calendarDayRs(), want);
  const by = (want: string) => days.filter((d) => resultOf(d.stats.net.r) === want).map((d) => d.stats.net);
  const sorted = [...days].sort((a, b) => b.stats.net.r - a.stats.net.r);
  const won = by("win");
  const lost = by("loss");
  return {
    tradingDays: days.length,
    winningDays: won.length,
    losingDays: lost.length,
    breakevenDays: by("breakeven").length,
    loggedDays: days.filter((d) => d.journaled).length + JOURNALED_NO_TRADE_DAYS.length,
    dayWinRatePct: days.length ? (won.length / days.length) * 100 : 0,
    maxConsecutiveWinningDays: run("win"),
    maxConsecutiveLosingDays: run("loss"),
    avgDay: avgAmount(days.map((d) => d.stats.net)),
    avgWinningDay: won.length ? avgAmount(won) : null,
    avgLosingDay: lost.length ? avgAmount(lost) : null,
    bestDay: { day: sorted[0]!.day, net: sorted[0]!.stats.net },
    worstDay: { day: sorted.at(-1)!.day, net: sorted.at(-1)!.stats.net },
    avgDailyVolume: days.reduce((s, d) => s + d.stats.volume, 0) / days.length,
  };
}

/* -------------------------------------------------------------------- Drawdown -------------------------------------------------------------------- */

/**
 * Drawdown on the realised balance (Ikram, 19 Nov 2026, feature-parity "Drawdown"): drawdown =
 * (peak equity − current) ÷ peak; max = the deepest; average = the mean of each episode's max
 * depth (an episode runs from a new peak to the next new peak); daily = the worst cumulative
 * realised net P&L during the day ÷ the day's starting balance, against the −2% daily stop.
 * Percentages are ≤ 0. Amounts are the fall in the view-mode units (R from the peak's cumulative R).
 */
export interface DrawdownEpisode {
  /** Day of the peak the episode starts from ("Start" for the starting balance). */
  readonly from: string;
  readonly trough: string;
  /** Day of the next new peak; null while the episode is still open. */
  readonly to: string | null;
  readonly depth: Amount;
  readonly pct: number;
}

export interface Drawdown {
  /** The deepest fall, negative. */
  readonly max: Amount;
  /** Of the peak equity, ≤ 0. */
  readonly maxPct: number;
  readonly from: string;
  /** Day of the deepest point. */
  readonly trough: string;
  readonly episodes: readonly DrawdownEpisode[];
  /** Mean of the episodes' max depth; null with no episode. */
  readonly average: { readonly amount: Amount; readonly pct: number } | null;
}

export function maxDrawdown(rows: readonly TradeRow[] = TRADE_ROWS): Drawdown {
  let cum: Amount = ZERO;
  let peak = { cum: ZERO as Amount, balance: STARTING_BALANCE, day: "Start" };
  let open: { from: string; trough: string; depth: Amount; pct: number } | null = null;
  const episodes: DrawdownEpisode[] = [];
  for (const { fixture } of rows) {
    cum = sumAmounts([cum, amountOf(fixture)]);
    const balance = STARTING_BALANCE + cum.usd;
    if (balance > peak.balance) {
      if (open) episodes.push({ ...open, to: fixture.day });
      open = null;
      peak = { cum, balance, day: fixture.day };
      continue;
    }
    const depth = { r: cum.r - peak.cum.r, usd: cum.usd - peak.cum.usd, pips: cum.pips - peak.cum.pips };
    const pct = ((balance - peak.balance) / peak.balance) * 100;
    if (pct < 0 && (!open || pct < open.pct)) open = { from: peak.day, trough: fixture.day, depth, pct };
  }
  if (open) episodes.push({ ...open, to: null });
  // The deepest episode by % of peak equity; its R and $ depth are reported with it.
  const deepest = [...episodes].sort((a, b) => a.pct - b.pct)[0];
  return {
    max: deepest?.depth ?? ZERO,
    maxPct: deepest?.pct ?? 0,
    from: deepest?.from ?? "Start",
    trough: deepest?.trough ?? "Start",
    episodes,
    average: episodes.length
      ? { amount: avgAmount(episodes.map((e) => e.depth)), pct: episodes.reduce((a, e) => a + e.pct, 0) / episodes.length }
      : null,
  };
}

/** Recovery factor = net profit $ ÷ max realised drawdown $ (Ikram, 19 Nov 2026, for the Health score); null with no drawdown. */
export function recoveryFactor(rows: readonly TradeRow[] = TRADE_ROWS): number | null {
  const dd = maxDrawdown(rows);
  if (dd.max.usd === 0) return null;
  return rows.reduce((a, r) => a + r.fixture.net, 0) / Math.abs(dd.max.usd);
}

export interface DailyDrawdown {
  readonly day: string;
  /** Balance before the day's first trade. */
  readonly startBalance: number;
  /** Worst cumulative realised net P&L during the day, in $, ≤ 0. */
  readonly worstUsd: number;
  /** ÷ the day's starting balance × 100, ≤ 0. */
  readonly pct: number;
}

/** Daily drawdown per trading day, from the fill points (realised only), oldest first. */
/**
 * The day's cumulative realised net P&L at each fill (Ikram, 19 Nov 2026): half the round-turn
 * commission is realised at the entry fill and half with each exit's share of the lots, as cTrader
 * charges it; P&L is realised only at exit fills, and a partial exit realises only its closed lots.
 * The last point equals the day's net.
 */
export function realisedPath(rows: readonly TradeRow[]): number[] {
  let cum = 0;
  const points: number[] = [];
  for (const { fixture, page } of rows) {
    const half = fixture.commission / 2;
    for (const e of page.executions) {
      if (e.gross === null) cum -= half;
      else cum += e.gross - half * (e.lots / fixture.lots);
      points.push(cum);
    }
  }
  return points;
}

export function dailyDrawdowns(): { readonly days: readonly DailyDrawdown[]; readonly max: DailyDrawdown; readonly averagePct: number; readonly dailyStopPct: number } {
  const days = [...tradingDays()].reverse().map((d) => {
    const first = d.rows[0]!.fixture;
    const startBalance = first.balanceAfter - first.net;
    const worstUsd = Math.min(0, ...realisedPath(d.rows));
    return { day: d.day, startBalance, worstUsd, pct: (worstUsd / startBalance) * 100 };
  });
  return {
    days,
    max: [...days].sort((a, b) => a.pct - b.pct)[0]!,
    averagePct: days.reduce((a, d) => a + d.pct, 0) / days.length,
    dailyStopPct: LAB_SETTINGS.risk.dailyStopPct!,
  };
}

/* ----------------------------------------------------------------- Performance ----------------------------------------------------------------- */

export type Grouping = "day" | "week" | "month";
export type PerformanceMetric = "cumulative" | "net" | "winRate" | "trades" | "profitFactor" | "expectancy" | "avgWinLoss";

/** Metrics offered in the pickers. Amounts follow the view mode; the rest are % , counts or R ratios. */
export const PERFORMANCE_METRICS: readonly { id: PerformanceMetric; label: string; kind: "amount" | "percent" | "count" | "ratio" }[] = [
  { id: "cumulative", label: "Net result, cumulative", kind: "amount" },
  { id: "net", label: "Net result", kind: "amount" },
  { id: "winRate", label: "Win %", kind: "percent" },
  { id: "trades", label: "Trade count", kind: "count" },
  { id: "profitFactor", label: "Profit factor", kind: "ratio" },
  { id: "expectancy", label: "Expectancy (R)", kind: "ratio" },
  { id: "avgWinLoss", label: "Avg win / avg loss", kind: "ratio" },
];

export interface PerformancePoint {
  readonly label: string;
  readonly trades: number;
  /** Net amount of the period (R decides colour). */
  readonly net: Amount;
  readonly cumulative: Amount;
  readonly winRate: number;
  readonly profitFactor: number | null;
  readonly expectancy: number | null;
  readonly expectancyTrades: number;
  readonly avgWinLoss: number | null;
}

/** One point per day, week (Monday start) or month, oldest first. */
export function performanceSeries(grouping: Grouping): PerformancePoint[] {
  const groups: { label: string; rows: TradeRow[] }[] =
    grouping === "day"
      ? [...tradingDays()].reverse().map((d) => ({ label: d.day, rows: [...d.rows] }))
      : grouping === "week"
        ? [...tradingWeeks()].reverse().map((w) => ({ label: `${w.monday} Nov`, rows: [...w.rows] }))
        : [{ label: "Nov 2026", rows: [...TRADE_ROWS] }];
  let cum: Amount = ZERO;
  return groups.map(({ label, rows }) => {
    const s = reportStats(rows);
    cum = sumAmounts([cum, s.net]);
    return {
      label,
      trades: s.trades,
      net: s.net,
      cumulative: cum,
      winRate: s.winRatePct,
      profitFactor: s.profitFactor,
      expectancy: s.expectancyR,
      expectancyTrades: s.expectancyTrades,
      avgWinLoss: s.avgWinLossRatio,
    };
  });
}

/** Best and lowest month and the average per month (Overview header). One fixture month, as in TradeZella with one month. */
export function monthHeadline() {
  const months = performanceSeries("month");
  const sorted = [...months].sort((a, b) => b.net.r - a.net.r);
  return { best: sorted[0]!, lowest: sorted.at(-1)!, average: avgAmount(months.map((m) => m.net)), months: months.length };
}

/* ---------------------------------------------------------------------- Tags ---------------------------------------------------------------------- */

export interface TagRowStats {
  readonly value: string;
  readonly trades: number;
  readonly winRatePct: number;
  readonly net: Amount;
  readonly avgWin: Amount | null;
  readonly avgLoss: Amount | null;
  /** Lots per day the tag traded. */
  readonly avgDailyVolume: number;
  /** Mistakes only: (avg net R with the mistake − avg net R of trades with no Mistakes tag) × trades (Ikram, 18 Nov 2026). */
  readonly costR?: number;
  readonly rows: readonly TradeRow[];
}

export interface CrossCell {
  readonly trades: number;
  readonly winRatePct: number | null;
  readonly net: Amount;
}

export interface TagReport {
  readonly id: string;
  readonly label: string;
  readonly rows: readonly TagRowStats[];
  readonly pairs: readonly string[];
  /** cross[tag][pair] */
  readonly cross: Readonly<Record<string, Readonly<Record<string, CrossCell>>>>;
  readonly headline: {
    readonly best: TagRowStats;
    readonly least: TagRowStats;
    readonly mostActive: TagRowStats;
    readonly bestWinRate: TagRowStats;
    /** How many tags share each top spot (1 = no tie). Ties are shown, not broken silently. */
    readonly ties: { readonly best: number; readonly least: number; readonly mostActive: number; readonly bestWinRate: number };
  } | null;
  /** Mistakes only: net R average of the clean trades the cost is measured against. */
  readonly cleanAvgR?: number;
  readonly cleanTrades?: number;
}

/** TradeZella's tab order (design-direction §2.8), with Chartemis's Model first. */
const CATEGORY_ORDER = ["model", "trend", "setups", "executionWindow", "news", "poi", "premiumDiscount", "session", "mistakes"];
export const TAG_CATEGORIES = [...TAXONOMY]
  .sort((a, b) => CATEGORY_ORDER.indexOf(a.id) - CATEGORY_ORDER.indexOf(b.id))
  .map((c) => ({ id: c.id, label: c.label }));

const tagsOf = (row: TradeRow, category: string) => row.page.tags.filter((t) => t.category === category).map((t) => t.value);

function statsFor(value: string, rows: readonly TradeRow[]): TagRowStats {
  const trades = rows.map((r) => r.fixture);
  const wins = trades.filter(isWin);
  const losses = trades.filter(isLoss);
  const days = new Set(trades.map((t) => t.day)).size;
  return {
    value,
    trades: trades.length,
    winRatePct: (wins.length / trades.length) * 100,
    net: sumAmounts(trades.map(amountOf)),
    avgWin: wins.length ? avgAmount(wins.map(amountOf)) : null,
    avgLoss: losses.length ? avgAmount(losses.map(amountOf)) : null,
    avgDailyVolume: trades.reduce((s, t) => s + t.lots, 0) / days,
    rows,
  };
}

export function tagReport(categoryId: string, source: readonly TradeRow[] = TRADE_ROWS): TagReport | undefined {
  const category = TAXONOMY.find((c) => c.id === categoryId);
  if (!category) return undefined;
  const values = [...new Set(source.flatMap((r) => tagsOf(r, categoryId)))];
  let rows = values.map((v) => statsFor(v, source.filter((r) => tagsOf(r, categoryId).includes(v))));
  const pairs = [...new Set(source.map((r) => r.fixture.pair))].sort();

  let cleanAvgR: number | undefined;
  let cleanTrades: number | undefined;
  if (categoryId === "mistakes") {
    // Reviewed trades only: an unreviewed trade has no Mistakes tag because nobody has looked yet (handoff Q43).
    const clean = source.filter((r) => r.fixture.reviewed && tagsOf(r, "mistakes").length === 0).map((r) => r.fixture.r);
    cleanTrades = clean.length;
    // With no clean trade in the set there is no baseline, so no cost (a recap then has no "Fix this first").
    cleanAvgR = clean.length ? clean.reduce((a, b) => a + b, 0) / clean.length : undefined;
    if (cleanAvgR !== undefined) {
      const base = cleanAvgR;
      rows = rows
        .map((row) => {
          const cost = (row.net.r / row.trades - base) * row.trades;
          // Floating-point noise on equal averages is no cost.
          return { ...row, costR: Math.abs(cost) < 1e-9 ? 0 : cost };
        })
        .sort((a, b) => a.costR - b.costR);
    }
  } else {
    rows = rows.sort((a, b) => b.net.r - a.net.r);
  }

  const cross: Record<string, Record<string, CrossCell>> = {};
  for (const row of rows) {
    cross[row.value] = {};
    for (const pair of pairs) {
      const t = row.rows.map((r) => r.fixture).filter((f) => f.pair === pair);
      cross[row.value]![pair] = {
        trades: t.length,
        winRatePct: t.length ? (t.filter(isWin).length / t.length) * 100 : null,
        net: sumAmounts(t.map(amountOf)),
      };
    }
  }

  const byNet = [...rows].sort((a, b) => b.net.r - a.net.r);
  const headline = rows.length
    ? {
        best: byNet[0]!,
        least: byNet.at(-1)!,
        mostActive: [...rows].sort((a, b) => b.trades - a.trades || b.net.r - a.net.r)[0]!,
        bestWinRate: [...rows].sort((a, b) => b.winRatePct - a.winRatePct || b.trades - a.trades)[0]!,
        ties: {
          best: rows.filter((x) => x.net.r === byNet[0]!.net.r).length,
          least: rows.filter((x) => x.net.r === byNet.at(-1)!.net.r).length,
          mostActive: rows.filter((x) => x.trades === Math.max(...rows.map((y) => y.trades))).length,
          bestWinRate: rows.filter((x) => x.winRatePct === Math.max(...rows.map((y) => y.winRatePct))).length,
        },
      }
    : null;

  return { id: category.id, label: category.label, rows, pairs, cross, headline, cleanAvgR, cleanTrades };
}

/** Net R by model (fixtures.md Derived: Traditional SMC +12.01R (4), SLQ −0.32R (6), SMC 2.0 −1.13R (2)). */
export function byModel() {
  const models = [...new Set(TRADE_ROWS.map((r) => r.fixture.model))];
  return models.map((model) => {
    const rows = TRADE_ROWS.filter((r) => r.fixture.model === model);
    return { model, trades: rows.length, net: sumAmounts(rows.map((r) => amountOf(r.fixture))) };
  });
}

/* ----------------------------------------------------------------------- Compare ----------------------------------------------------------------------- */

/** One Compare group (TradeZella's fields: Symbol, Tags, Side, Trade P&L, start and end date). Empty = any. */
export interface CompareFilter {
  readonly symbols?: readonly string[];
  /** "category:value" */
  readonly tags?: readonly string[];
  readonly side?: "Long" | "Short";
  /** Trade P&L by result (net R, ±0.1R breakeven). */
  readonly result?: TradeResult;
  /** Day of month, inclusive (the fixture month). */
  readonly from?: number;
  readonly to?: number;
}

export function filterRows(filter: CompareFilter, source: readonly TradeRow[] = TRADE_ROWS): TradeRow[] {
  return source.filter(({ fixture: t, page }) => {
    const dom = Number(t.day.split(" ")[0]);
    if (filter.symbols?.length && !filter.symbols.includes(t.pair)) return false;
    if (filter.tags?.length && !filter.tags.every((k) => page.tags.some((tag) => `${tag.category}:${tag.value}` === k))) return false;
    if (filter.side && t.direction !== filter.side) return false;
    if (filter.result && resultOf(t.r) !== filter.result) return false;
    if (filter.from !== undefined && dom < filter.from) return false;
    if (filter.to !== undefined && dom > filter.to) return false;
    return true;
  });
}

/** Deepest peak-to-trough fall of a set of trades' cumulative net R (≤ 0), starting from zero. */
export function deepestFallR(rows: readonly TradeRow[]): number {
  let cum = 0;
  let peak = 0;
  let worst = 0;
  for (const r of rows) {
    cum += r.fixture.r;
    peak = Math.max(peak, cum);
    worst = Math.min(worst, cum - peak);
  }
  return worst;
}

export interface CompareSide {
  readonly label: string;
  readonly rows: readonly TradeRow[];
  readonly stats: ReportStats;
  /** Deepest fall of the group's own cumulative net R, peak to trough, from zero (Ikram, 19 Nov 2026): no balance, no %. */
  readonly deepestFallR: number;
  /** Cumulative net after each trade, from zero, by day. */
  readonly cumulative: readonly { readonly day: string; readonly cum: Amount }[];
}

function compareSide(label: string, filter: CompareFilter): CompareSide {
  const rows = filterRows(filter);
  let cum: Amount = ZERO;
  return {
    label,
    rows,
    stats: reportStats(rows),
    deepestFallR: deepestFallR(rows),
    cumulative: rows.map((r) => {
      cum = sumAmounts([cum, amountOf(r.fixture)]);
      return { day: r.fixture.day, cum };
    }),
  };
}

/** The lab's sample comparison (Ikram, 19 Nov 2026): EUR/USD vs USD/CAD, all of November. */
export const COMPARE_SAMPLE = {
  a: { label: "EUR/USD", filter: { symbols: ["EUR/USD"] } as CompareFilter },
  b: { label: "USD/CAD", filter: { symbols: ["USD/CAD"] } as CompareFilter },
};

export function compareGroups(a = COMPARE_SAMPLE.a, b = COMPARE_SAMPLE.b): readonly [CompareSide, CompareSide] {
  return [compareSide(a.label, a.filter), compareSide(b.label, b.filter)];
}

/* ---------------------------------------------------------------------- Calendar ---------------------------------------------------------------------- */

export interface CalendarCell {
  readonly date: string;
  readonly dayOfMonth: number;
  /** Null on a day with no trades: it stays blank. */
  readonly result: TradeResult | null;
  readonly net: Amount | null;
  readonly trades: number;
}

/** A year of months, each a Monday-first grid of weeks (null = padding outside the month). */
export function yearCalendar(year: number): { readonly month: number; readonly label: string; readonly weeks: (CalendarCell | null)[][] }[] {
  return Array.from({ length: 12 }, (_, i) => {
    const month = i + 1;
    const first = new Date(Date.UTC(year, i, 1));
    const days = new Date(Date.UTC(year, i + 1, 0)).getUTCDate();
    const lead = (first.getUTCDay() + 6) % 7;
    const cells: (CalendarCell | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= days; d++) {
      const rows = year === 2026 && month === 11 ? TRADE_ROWS.filter((r) => Number(r.fixture.day.split(" ")[0]) === d) : [];
      cells.push({
        date: `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
        dayOfMonth: d,
        result: rows.length ? dayResult(rows.map((r) => r.fixture.r)) : null,
        net: rows.length ? sumAmounts(rows.map((r) => amountOf(r.fixture))) : null,
        trades: rows.length,
      });
    }
    while (cells.length % 7) cells.push(null);
    const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
    return { month, label: first.toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }), weeks };
  });
}

/* ----------------------------------------------------------------------- Recaps ----------------------------------------------------------------------- */

export interface GroupLine {
  readonly name: string;
  readonly trades: number;
  readonly winRatePct: number;
  readonly avgR: number;
}

export interface Recap {
  readonly id: string;
  readonly kind: "weekly" | "monthly";
  readonly label: string;
  /** "Mon 16 Nov 2026" */
  readonly created: string;
  readonly from: number;
  readonly to: number;
  readonly sample: boolean;
  readonly viewed: boolean;
  readonly rows: readonly TradeRow[];
  readonly stats: ReportStats;
  readonly discipline: ReturnType<typeof disciplineScore>;
  readonly byModel: readonly GroupLine[];
  readonly bySetup: readonly GroupLine[];
  readonly ruleBreaks: { readonly trades: readonly TradeRow[]; readonly netR: number };
  /** Mistake tags seen on 2 or more trades in the period. */
  readonly recurringMistakes: readonly { readonly value: string; readonly trades: number }[];
  /**
   * "Fix this first" (Ikram, 19 Nov 2026): the costliest mistake with its sample sizes; "none" when
   * no mistake cost R; "no-baseline" when the period has no clean reviewed trade to measure against.
   */
  readonly fixFirst:
    | { readonly kind: "cost"; readonly value: string; readonly costR: number; readonly trades: number; readonly cleanTrades: number; readonly cleanAvgR: number }
    | {
        readonly kind: "none";
        /** Mistakes that beat the clean trades: shown as they are, never as a gain (Ikram, 19 Nov 2026). */
        readonly outperformed: readonly { readonly value: string; readonly trades: number }[];
        readonly cleanTrades: number;
        readonly cleanAvgR: number | null;
      }
    | { readonly kind: "no-baseline" };
}

const groupLines = (rows: readonly TradeRow[], key: (r: TradeRow) => string): GroupLine[] => {
  const names = [...new Set(rows.map(key))];
  return names
    .map((name) => {
      const t = rows.filter((r) => key(r) === name).map((r) => r.fixture);
      return { name, trades: t.length, winRatePct: (t.filter(isWin).length / t.length) * 100, avgR: t.reduce((a, x) => a + x.r, 0) / t.length };
    })
    .sort((x, y) => y.trades - x.trades || y.avgR - x.avgR);
};

function buildRecap(kind: "weekly" | "monthly", id: string, label: string, created: string, from: number, to: number, sample: boolean, viewed: boolean): Recap {
  const rows = filterRows({ from, to });
  const mistakes = tagReport("mistakes", rows);
  const costly = (mistakes?.rows ?? []).filter((r) => r.costR !== undefined && r.costR < 0);
  const breaks = rows.filter((r) => r.fixture.ruleBreak);
  return {
    id,
    kind,
    label,
    created,
    from,
    to,
    sample,
    viewed,
    rows,
    stats: reportStats(rows),
    discipline: disciplineScore(rows.map((r) => r.fixture)),
    byModel: groupLines(rows, (r) => r.fixture.model),
    bySetup: groupLines(rows, (r) => r.fixture.setup),
    ruleBreaks: { trades: breaks, netR: breaks.reduce((a, r) => a + r.fixture.r, 0) },
    // Recurring = seen on 2 or more trades in the period (Ikram, 19 Nov 2026).
    recurringMistakes: (mistakes?.rows ?? []).filter((r) => r.trades >= 2).map((r) => ({ value: r.value, trades: r.trades })),
    fixFirst:
      rows.length && mistakes?.cleanTrades === 0
        ? { kind: "no-baseline" }
        : costly.length
          ? { kind: "cost", value: costly[0]!.value, costR: costly[0]!.costR!, trades: costly[0]!.trades, cleanTrades: mistakes!.cleanTrades!, cleanAvgR: mistakes!.cleanAvgR! }
          : {
              kind: "none",
              outperformed: (mistakes?.rows ?? []).filter((r) => (r.costR ?? 0) > 0).map((r) => ({ value: r.value, trades: r.trades })),
              cleanTrades: mistakes?.cleanTrades ?? 0,
              cleanAvgR: mistakes?.cleanAvgR ?? null,
            },
  };
}

/**
 * Recaps due at the lab's now (Thu 19 Nov 2026): a weekly recap on the Monday after each Mon–Fri
 * week with 4 or more trades (feature-parity), and the monthly recap once the month has ended.
 * November's monthly recap is added as a labelled sample (Ikram, 19 Nov 2026). Newest first.
 */
export function recaps(): Recap[] {
  // Lab shortcut: day-of-month arithmetic inside the fixture month; real dates in Phase 5.
  // "Viewed" on the first week is sample state.
  const weekly = [...tradingWeeks()]
    .filter((w) => w.monday + 7 <= FIXTURE_TODAY && w.stats.trades >= 4)
    .map((w) =>
      buildRecap("weekly", `week-2026-11-${String(w.monday).padStart(2, "0")}`, `Week of ${w.monday} Nov`, `Mon ${w.monday + 7} Nov 2026`, w.monday, w.monday + 4, false, w.monday === 2),
    );
  // The month is not finished: the sample covers 1 Nov to today.
  const sample = buildRecap("monthly", "month-2026-11", "November 2026", "—", 1, FIXTURE_TODAY, true, false);
  return [sample, ...weekly.sort((x, y) => y.from - x.from)];
}

export const recapById = (id: string) => recaps().find((r) => r.id === id);
