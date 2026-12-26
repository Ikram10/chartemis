import { byModel as coreByModel, compareSide as coreCompareSide, dailyDrawdowns as coreDailyDrawdowns, dayResult as coreDayResult, dayStats as coreDayStats, deepestFallR as coreDeepestFallR, expectancyR, filterTrades, groupLines as coreGroupLines, performanceSeries as corePerformanceSeries, recapFigures, tagReport as coreTagReport, weekdayOf, yearCalendar as coreYearCalendar, type AnalyticsTrade, type DayAmount, type StatAmount, longestDayStreak as coreLongestDayStreak, longestStreak as coreLongestStreak, maxDrawdown as coreMaxDrawdown, realisedPath as coreRealisedPath, recoveryFactor as coreRecoveryFactor, reportStats as coreReportStats, type DailyDrawdown as CoreDailyDrawdown } from "@chartemis/core";
import { missedRuleIdsOf } from "@/lib/evidence/evidence";
import type { TradeResult } from "@/components/result-badge";
import { sumAmounts, type Amount } from "@/lib/view-mode";
import { FIXTURE_TAG_CATEGORIES } from "./fixture-tags";
import { STARTING_BALANCE, type FixtureTrade } from "./fixtures";
import { FIXTURE_TODAY, JOURNALED_NO_TRADE_DAYS } from "./system-data";
import { disciplineScore, labAmount, periodStats, statTradeOf, TRADE_ROWS, tradingDays, tradingWeeks, type PeriodStats, type TradeRow } from "./trades-data";
import { LAB_SETTINGS } from "./trading-settings";
import { gradedTrades, isAPlusSnapshot, TEMPLATE_OF_FIXTURE } from "./next-models-data";
import { FIELD_REPORTS } from "@/lib/reports/live-categories";
import { letterOfSnapshot } from "@/lib/grading/view";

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

/* ----------------------------------------------------------- Core analytics adapter (Phase 5A) ----------------------------------------------------------- */

/** A fixture row as core analytics read it, carrying the row back for the lab screens. */
export type LabTrade = AnalyticsTrade & { readonly row: TradeRow };

const dayKeyOf = (t: FixtureTrade) => t.openedAt.slice(0, 10);
/** "2026-11-19" -> "19 Nov", the fixture's own day label. */
const dayLabel = (key: string) => `${Number(key.slice(8, 10))} Nov`;

export function labTradeOf(row: TradeRow): LabTrade {
  const t = row.fixture;
  const day = dayKeyOf(t);
  const [h, m] = t.time.split(":").map(Number) as [number, number];
  return {
    ...statTradeOf(t),
    plannedR: row.page.plannedR,
    id: row.slug,
    symbol: t.pair,
    day,
    opened: { day, weekday: weekdayOf(day), hour: h, minute: m },
    model: t.model,
    discretionary: false,
    session: row.page.session,
    window: t.window,
    tags: row.page.tags,
    graded: t.reviewed,
    ruleBreak: t.ruleBreak,
    hardRuleMissed: t.autoFail !== null,
    // The fixture grade's A+ (Q17), as the trade list and trade pages read it (audit P2-4: the Scores card counts it).
    ...(() => {
      const g = gradedTrades(TEMPLATE_OF_FIXTURE[t.model]).find((x) => x.trade.day === t.day);
      const aPlus = g ? isAPlusSnapshot(g.snapshot) : false;
      return { aPlus, letter: g ? letterOfSnapshot(g.snapshot, aPlus, t.r === null) : null, ...(g ? { missedRuleIds: missedRuleIdsOf(g.snapshot), score: { passed: g.snapshot.score.passed, total: g.snapshot.score.total } } : {}) };
    })(),
    row,
  };
}

const LAB_TRADES: readonly LabTrade[] = TRADE_ROWS.map(labTradeOf);
const labTrades = (rows: readonly TradeRow[]) => (rows === TRADE_ROWS ? LAB_TRADES : rows.map(labTradeOf));
const rowsOf = (trades: readonly LabTrade[]) => trades.map((t) => t.row);

/** Every fixture trade has an R, so a null here is a bug, never a 0R. */
function withR(r: number | null): number {
  if (r === null) throw new Error("A lab figure has no R: every fixture trade should have one");
  return r;
}
const dayAmount = (a: DayAmount): Amount => ({ r: withR(a.r), usd: a.money, pips: a.pips });
const statAmount = (a: StatAmount): Amount => labAmount(a);

/* ------------------------------------------------------------------ Month stats ------------------------------------------------------------------ */

export interface ReportStats extends PeriodStats {
  /** Trades with an R: the base of every R average (a trade with no R is never 0R). */
  readonly withR: number;
  readonly avgWin: Amount;
  /** Negative. */
  readonly avgLoss: Amount;
  /** Null when no trade has an R: shown as "—", never 0R (non-negotiable 2). */
  readonly avgTrade: Amount | null;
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

/** Longest run of `want` results in order (core `longestStreak`: a breakeven neither extends nor breaks it). */
export const longestStreak = (results: readonly TradeResult[], want: "win" | "loss"): number => coreLongestStreak(results, want);

/** The sample mean of net R over closed trades (Q74; core `expectancyR`). `null` is a trade with no R, which is left out. */
export const netRMean = (netRs: readonly (number | null)[]) => expectancyR(netRs);

export function reportStats(rows: readonly TradeRow[] = TRADE_ROWS): ReportStats {
  const trades = rows.map((r) => r.fixture);
  // The Trade page's R decides whether a trade has one (12 Oct shows its stop as imported, so none).
  const stats = trades.map((t, i) => ({ ...statTradeOf(t), r: rows[i]!.page.rResult.kind === "ok" ? t.r : null, plannedR: rows[i]!.page.plannedR }));
  const s = coreReportStats(stats);
  const base = periodStats(trades);
  return {
    ...base,
    withR: s.withR,
    // Results on the same nullable-R base as the averages and streaks (rules-auditor, 26 Nov 2026).
    wins: s.wins,
    breakevens: s.breakevens,
    losses: s.losses,
    winRatePct: s.winRatePct ?? 0,
    profitFactor: s.profitFactor,
    avgWin: s.avgWin ? labAmount(s.avgWin) : ZERO,
    avgLoss: s.avgLoss ? labAmount(s.avgLoss) : ZERO,
    avgTrade: s.avgTrade && s.avgTrade.r !== null ? labAmount({ ...s.avgTrade, r: s.avgTrade.r }) : null,
    expectancyR: s.expectancyR,
    expectancyTrades: s.expectancyTrades,
    avgWinLossRatio: s.avgWinLossRatio,
    largestWin: s.largestWin === null ? null : trades[s.largestWin]!,
    largestLoss: s.largestLoss === null ? null : trades[s.largestLoss]!,
    maxConsecutiveWins: s.maxConsecutiveWins,
    maxConsecutiveLosses: s.maxConsecutiveLosses,
    longWinRatePct: s.longWinRatePct,
    shortWinRatePct: s.shortWinRatePct,
    longs: s.longs,
    shorts: s.shorts,
    avgHold: { all: s.avgHold.all ?? 0, winners: s.avgHold.winners, losers: s.avgHold.losers, breakevens: s.avgHold.breakevens },
    longestHoldMin: s.longestHoldMin,
    // No stop, no planned R (design-direction §3): such trades are left out, never counted as 0.
    avgPlannedR: s.avgPlannedR,
    plannedRTrades: s.plannedRTrades,
    avgRealizedR: s.expectancyR,
  };
}

/* ------------------------------------------------------------------- Day stats ------------------------------------------------------------------- */

/** A day's result from its trades' net R: breakeven when the sum is within ±0.1R, boundary included (Ikram, 19 Nov 2026). */
export const dayResult = (netRs: readonly number[]): TradeResult => coreDayResult(netRs) ?? "breakeven";

/**
 * Longest run of winning or losing days over calendar days, oldest first. Each entry is that
 * day's trades' net R; an empty entry is a day with no trades, which is skipped (neither breaks
 * nor extends). A breakeven day (summed net within ±0.1R) is skipped too (Ikram, 19 Nov 2026).
 */
export const longestDayStreak = (days: readonly (readonly number[])[], want: "win" | "loss"): number => coreLongestDayStreak(days, want);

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
  const d = coreDayStats(LAB_TRADES);
  const days = tradingDays();
  return {
    tradingDays: d.tradingDays,
    winningDays: d.winningDays,
    losingDays: d.losingDays,
    breakevenDays: d.breakevenDays,
    loggedDays: days.filter((x) => x.journaled).length + JOURNALED_NO_TRADE_DAYS.length,
    dayWinRatePct: d.dayWinRatePct ?? 0,
    maxConsecutiveWinningDays: d.maxConsecutiveWinningDays,
    maxConsecutiveLosingDays: d.maxConsecutiveLosingDays,
    avgDay: d.avgDay ? dayAmount(d.avgDay) : ZERO,
    avgWinningDay: d.avgWinningDay ? dayAmount(d.avgWinningDay) : null,
    avgLosingDay: d.avgLosingDay ? dayAmount(d.avgLosingDay) : null,
    bestDay: { day: dayLabel(d.bestDay!.day), net: statAmount(d.bestDay!.net) },
    worstDay: { day: dayLabel(d.worstDay!.day), net: statAmount(d.worstDay!.net) },
    avgDailyVolume: d.avgDailyVolume ?? 0,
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

/** Core `maxDrawdown` over the fixture trades, each point labelled with its day. */
export function maxDrawdown(rows: readonly TradeRow[] = TRADE_ROWS): Drawdown {
  const d = coreMaxDrawdown(
    rows.map(({ fixture }) => ({ label: fixture.day, amount: { r: fixture.r, money: fixture.net, pips: fixture.pips } })),
    STARTING_BALANCE,
  );
  const depth = (x: { r: number | null; money: number; pips: number }): Amount => labAmount({ ...x, r: withR(x.r) });
  return {
    ...d,
    max: depth(d.max),
    episodes: d.episodes.map((e) => ({ ...e, depth: depth(e.depth) })),
    average: d.average ? { amount: depth(d.average.amount), pct: d.average.pct } : null,
  };
}

/** Recovery factor = net profit $ ÷ max realised drawdown $ (Ikram, 19 Nov 2026, for the Health score); null with no drawdown. */
export function recoveryFactor(rows: readonly TradeRow[] = TRADE_ROWS): number | null {
  const dd = maxDrawdown(rows);
  return coreRecoveryFactor(
    rows.reduce((a, r) => a + r.fixture.net, 0),
    { max: { r: dd.max.r, money: dd.max.usd, pips: dd.max.pips } },
  );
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

export const realisedTradeOf = ({ fixture, page }: TradeRow) => ({
  commission: fixture.commission,
  lots: fixture.lots,
  fills: page.executions.map((e) => ({ lots: e.lots, gross: e.gross })),
});

/**
 * The day's cumulative realised net P&L at each fill (core `realisedPath`; Ikram, 19 Nov 2026): half
 * the round-turn commission at the entry fill and half with each exit's share of the lots. The last
 * point equals the day's net.
 */
export const realisedPath = (rows: readonly TradeRow[]): number[] => coreRealisedPath(rows.map(realisedTradeOf));

export function dailyDrawdowns(): { readonly days: readonly DailyDrawdown[]; readonly max: DailyDrawdown; readonly averagePct: number; readonly dailyStopPct: number } {
  const d = coreDailyDrawdowns(
    [...tradingDays()].reverse().map((day) => {
      const first = day.rows[0]!.fixture;
      return { day: day.day, startBalance: first.balanceAfter - first.net, trades: day.rows.map(realisedTradeOf) };
    }),
    LAB_SETTINGS.risk.dailyStopPct,
  );
  const lab = (x: CoreDailyDrawdown): DailyDrawdown => ({ day: x.day, startBalance: x.startBalance, worstUsd: x.worst, pct: x.pct });
  return { days: d.days.map(lab), max: lab(d.max!), averagePct: d.averagePct!, dailyStopPct: d.dailyStopPct! };
}

/* ----------------------------------------------------------------- Performance ----------------------------------------------------------------- */

export type Grouping = "day" | "week" | "month";
export type PerformanceMetric = "cumulative" | "net" | "winRate" | "trades" | "profitFactor" | "expectancy" | "avgWinLoss";

/** Metrics offered in the pickers. Amounts follow the view mode; the rest are % , counts or R ratios. */
export const PERFORMANCE_METRICS: readonly { id: PerformanceMetric; label: string; kind: "amount" | "percent" | "count" | "ratio" }[] = [
  { id: "cumulative", label: "Net result, cumulative", kind: "amount" },
  { id: "net", label: "Net result", kind: "amount" },
  { id: "winRate", label: "Win rate", kind: "percent" },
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

/** One point per day, week (Monday start) or month, oldest first (core `performanceSeries`). */
export function performanceSeries(grouping: Grouping): PerformancePoint[] {
  return corePerformanceSeries(LAB_TRADES, grouping).map((p) => ({
    label: grouping === "day" ? dayLabel(p.key) : grouping === "week" ? dayLabel(p.key) : "Nov 2026",
    trades: p.trades.length,
    net: statAmount(p.net),
    cumulative: statAmount(p.cumulative),
    winRate: p.winRatePct ?? 0,
    profitFactor: p.profitFactor,
    expectancy: p.expectancy,
    expectancyTrades: p.expectancyTrades,
    avgWinLoss: p.avgWinLoss,
  }));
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
/** Model first (a field, reported like a tag), then the fixture tag categories. */
export const TAG_CATEGORIES = [{ id: "model", label: "Model" }, ...FIXTURE_TAG_CATEGORIES]
  .sort((a, b) => CATEGORY_ORDER.indexOf(a.id) - CATEGORY_ORDER.indexOf(b.id))
  .map((c) => ({ id: c.id, label: c.label }));

/** The categories with a tag report: Model, window and session have reports of their own (25 Dec 2026). */
export const TAG_REPORT_CATEGORIES = TAG_CATEGORIES.filter((c) => !Object.hasOwn(FIELD_REPORTS, c.id));

/** Core `tagReport` over fixture rows; Mistakes rank by cost against clean reviewed trades (Q43). */
export function tagReport(categoryId: string, source: readonly TradeRow[] = TRADE_ROWS): TagReport | undefined {
  const category = TAG_CATEGORIES.find((c) => c.id === categoryId);
  if (!category) return undefined;
  const r = coreTagReport(labTrades(source), categoryId, { mistakes: categoryId === "mistakes" });
  const row = (x: (typeof r.rows)[number]): TagRowStats => ({
    value: x.value,
    trades: x.trades,
    winRatePct: x.winRatePct ?? 0,
    net: statAmount(x.net),
    avgWin: x.avgWin ? statAmount(x.avgWin) : null,
    avgLoss: x.avgLoss ? statAmount(x.avgLoss) : null,
    avgDailyVolume: x.avgDailyVolume,
    ...(x.costR !== undefined ? { costR: x.costR } : {}),
    rows: rowsOf(x.rows),
  });
  const rows = r.rows.map(row);
  const byValue = new Map(rows.map((x) => [x.value, x]));
  const cross: Record<string, Record<string, CrossCell>> = {};
  for (const [tag, cells] of Object.entries(r.cross)) {
    cross[tag] = Object.fromEntries(Object.entries(cells).map(([pair, c]) => [pair, { trades: c.trades, winRatePct: c.winRatePct, net: statAmount(c.net) }]));
  }
  const headline = r.headline
    ? {
        best: byValue.get(r.headline.best.value)!,
        least: byValue.get(r.headline.least.value)!,
        mostActive: byValue.get(r.headline.mostActive.value)!,
        bestWinRate: byValue.get(r.headline.bestWinRate.value)!,
        ties: r.headline.ties,
      }
    : null;
  return { id: category.id, label: category.label, rows, pairs: r.symbols, cross, headline, cleanAvgR: r.cleanAvgR, cleanTrades: r.cleanTrades };
}

/** Net R by model (fixtures.md Derived: Traditional SMC +12.01R (4), SLQ −0.32R (6), SMC 2.0 −1.13R (2)). */
export function byModel() {
  return coreByModel(LAB_TRADES).map((m) => ({ model: m.model as FixtureTrade["model"], trades: m.trades.length, net: statAmount(m.net) }));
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

const domKey = (dom: number) => `2026-11-${String(dom).padStart(2, "0")}`;

export function filterRows(filter: CompareFilter, source: readonly TradeRow[] = TRADE_ROWS): TradeRow[] {
  // TradeZella's Tags field: every listed tag must be on the trade.
  const tagged = labTrades(source).filter((t) => (filter.tags ?? []).every((k) => t.tags.some((tag) => `${tag.category}:${tag.value}` === k)));
  return rowsOf(
    filterTrades(tagged, {
      symbols: filter.symbols,
      sides: filter.side ? [filter.side === "Long" ? "long" : "short"] : undefined,
      results: filter.result ? [filter.result] : undefined,
      from: filter.from !== undefined ? domKey(filter.from) : undefined,
      to: filter.to !== undefined ? domKey(filter.to) : undefined,
    }),
  );
}

/** Deepest peak-to-trough fall of a set of trades' cumulative net R (<= 0), starting from zero (core `deepestFallR`). */
export const deepestFallR = (rows: readonly TradeRow[]): number => coreDeepestFallR(labTrades(rows));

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
  const side = coreCompareSide(label, labTrades(rows));
  return {
    label,
    rows,
    stats: reportStats(rows),
    deepestFallR: side.deepestFallR,
    cumulative: side.cumulative.map((c) => ({ day: dayLabel(c.day), cum: statAmount(c.cum) })),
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

/** A year of months, each a Monday-first grid of weeks (null = padding outside the month; core `yearCalendar`). */
export function yearCalendar(year: number): { readonly month: number; readonly label: string; readonly weeks: (CalendarCell | null)[][] }[] {
  return coreYearCalendar(LAB_TRADES, year).map((m) => ({
    month: m.month,
    label: m.label,
    weeks: m.weeks.map((w) => w.map((c) => (c ? { date: c.date, dayOfMonth: c.dayOfMonth, result: c.result, net: c.net ? statAmount(c.net) : null, trades: c.trades } : null))),
  }));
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

const lines = (rows: readonly TradeRow[], key: (t: LabTrade) => string | null): GroupLine[] =>
  coreGroupLines(labTrades(rows), key).map((l) => ({ name: l.name, trades: l.trades, winRatePct: l.winRatePct ?? 0, avgR: withR(l.avgR) }));

function buildRecap(kind: "weekly" | "monthly", id: string, label: string, created: string, from: number, to: number, sample: boolean, viewed: boolean): Recap {
  const rows = filterRows({ from, to });
  const f = recapFigures(labTrades(rows), { mistakesCategory: "mistakes", setupOf: (t) => t.row.fixture.setup });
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
    byModel: lines(rows, (t) => t.model),
    bySetup: lines(rows, (t) => t.row.fixture.setup),
    ruleBreaks: { trades: rowsOf(f.ruleBreaks.trades), netR: f.ruleBreaks.netR ?? 0 },
    recurringMistakes: f.recurringMistakes,
    fixFirst: f.fixFirst,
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
