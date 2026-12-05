/**
 * The Reports figures (Phase 5C, design-direction §2.8): Performance, Overview and the tag reports,
 * pure so the lab (fixture month) and the app (the analytics dataset) share them. Built once on the
 * server from the trades the URL selects; plain data, so it crosses to the client, where each amount
 * is shown in the unit of the view mode.
 *
 * - R is net and nullable (non-negotiable 2): an amount's R is null when no trade in it has one,
 *   and is shown as "—", never 0R.
 * - Money needs one currency (Q93): the page passes no base balance with mixed currencies.
 * - Profit factor leaves breakevens out (Q7); scratch = breakeven (Q45).
 * - The realised drawdown is fill by fill (feature-parity "Drawdown", 29 Nov 2026), as the
 *   Dashboard and the Health score read it.
 */
import {
  dailyDrawdowns,
  dayStats,
  maxDrawdown,
  performanceSeries,
  recoveryFactor,
  reportStats,
  tagReport,
  tradeDays,
  type AnalyticsTrade,
  type DayAmount,
  type Grouping,
  type RealisedTrade,
  type StatAmount,
} from "@chartemis/core";
import { dayLabel, realisedPoints } from "@/lib/dashboard/figures";

/** An amount in every unit: R (null with no R), money in the account currency (`usd` for the lab's name), pips. */
export interface RepAmount {
  readonly r: number | null;
  readonly usd: number;
  readonly pips: number;
}

const amount = (a: StatAmount, withR: number): RepAmount => ({ r: withR ? a.r : null, usd: a.money, pips: a.pips });
const dayAmount = (a: DayAmount | null): RepAmount | null => (a ? { r: a.r, usd: a.money, pips: a.pips } : null);

export interface RepTrade {
  readonly id: string;
  readonly label: string;
  readonly amount: RepAmount;
}

export interface RepStats {
  readonly trades: number;
  readonly withR: number;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  readonly net: RepAmount;
  readonly gross: RepAmount;
  readonly commission: number;
  readonly swap: number;
  readonly volume: number;
  readonly winRatePct: number | null;
  readonly profitFactor: number | null;
  readonly avgWin: RepAmount | null;
  readonly avgLoss: RepAmount | null;
  readonly avgTrade: RepAmount | null;
  readonly expectancyR: number | null;
  readonly expectancyTrades: number;
  readonly avgWinLossRatio: number | null;
  readonly largestWin: RepTrade | null;
  readonly largestLoss: RepTrade | null;
  readonly maxConsecutiveWins: number;
  readonly maxConsecutiveLosses: number;
  readonly longs: number;
  readonly shorts: number;
  readonly longWinRatePct: number | null;
  readonly shortWinRatePct: number | null;
  /** Minutes. "breakevens" is the scratch hold (Q45: scratch = breakeven, ±0.1R). */
  readonly avgHold: { readonly all: number | null; readonly winners: number | null; readonly losers: number | null; readonly breakevens: number | null };
  readonly longestHoldMin: number;
  readonly avgPlannedR: number | null;
  readonly plannedRTrades: number;
}

export interface RepDay {
  readonly key: string;
  readonly label: string;
  readonly net: RepAmount;
}

export interface RepDays {
  readonly tradingDays: number;
  readonly daysWithResult: number;
  readonly winningDays: number;
  readonly losingDays: number;
  readonly breakevenDays: number;
  /** Days with a journal entry, trading or not; null when the journal isn't read. */
  readonly loggedDays: number | null;
  readonly dayWinRatePct: number | null;
  readonly maxConsecutiveWinningDays: number;
  readonly maxConsecutiveLosingDays: number;
  readonly avgDay: RepAmount | null;
  readonly avgWinningDay: RepAmount | null;
  readonly avgLosingDay: RepAmount | null;
  readonly bestDay: RepDay | null;
  readonly worstDay: RepDay | null;
  readonly avgDailyVolume: number | null;
}

export interface RepDrawdown {
  /** The deepest fall, ≤ 0 (R null when the fall holds no trade with an R). */
  readonly max: RepAmount;
  /** Of peak equity, ≤ 0. */
  readonly maxPct: number;
  /** Day labels of the peak and the deepest point ("Start" for the opening balance). */
  readonly from: string;
  readonly trough: string;
  readonly episodes: number;
  /** Mean of the episodes' deepest falls, ≤ 0; null with none. */
  readonly averagePct: number | null;
  /** Net money ÷ the deepest money fall; null with no fall. */
  readonly recoveryFactor: number | null;
}

export interface RepDailyDrawdown {
  readonly days: number;
  readonly worst: { readonly label: string; readonly pct: number };
  readonly averagePct: number;
  readonly dailyStopPct: number | null;
  /** Each trading day's worst realised dip, % of its starting balance (≤ 0), in day order. */
  readonly list: readonly { readonly label: string; readonly pct: number }[];
}

export interface RepPoint {
  readonly key: string;
  readonly label: string;
  readonly trades: number;
  readonly net: RepAmount;
  readonly cumulative: RepAmount;
  readonly winRate: number | null;
  readonly profitFactor: number | null;
  readonly expectancy: number | null;
  readonly expectancyTrades: number;
  readonly avgWinLoss: number | null;
}

export interface ReportsFigures {
  readonly stats: RepStats;
  readonly days: RepDays;
  /** Null with no money base (mixed currencies, an unread ledger) or no trades. */
  readonly drawdown: RepDrawdown | null;
  readonly dailyDrawdown: RepDailyDrawdown | null;
  readonly series: Readonly<Record<Grouping, readonly RepPoint[]>>;
  readonly headline: { readonly best: RepPoint; readonly lowest: RepPoint; readonly average: RepAmount; readonly months: number; /** Months best and lowest were ranked over (with R, when any has one). */ readonly ranked: number } | null;
  /** Each trade in close order, for the cumulative chart. */
  readonly trades: readonly RepTrade[];
  /** Each trading day, for the daily chart. */
  readonly daily: readonly (RepDay & { readonly trades: number })[];
}

export interface ReportsInput {
  /** The selected trades in close order. */
  readonly trades: readonly AnalyticsTrade[];
  /** Each trade's fills, for the realised drawdown fill by fill; a trade missing here counts whole at its close. */
  readonly fills?: ReadonlyMap<string, RealisedTrade & { readonly at?: readonly string[] }>;
  /** The balance just before the set's first trade; null with no single currency (Q93) or an unread ledger. */
  readonly openingBalance: number | null;
  /** A reset inside the period: the drawdown restarts there, from the ledger's balance then (Q81). */
  readonly drawdownFrom?: { readonly at: Date; readonly opening: number } | null;
  /** Each trading day's balance before its first trade, for the daily drawdown; omit to leave it out. */
  readonly dayStartBalance?: (firstClose: Date) => number | null;
  /** The user's daily stop, ≤ 0; null when off. */
  readonly dailyStopPct?: number | null;
  /** How many days have a journal entry; omit when the journal isn't read. */
  readonly loggedDays?: number;
  /** The band the selected accounts share for a day's result, else ±0.1R. */
  readonly breakevenR: number;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
const monthLabel = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]!.slice(0, 3)} ${key.slice(0, 4)}`;
const pointLabel = (key: string, grouping: Grouping) => (grouping === "month" ? monthLabel(key) : dayLabel(key));

function seriesOf(trades: readonly AnalyticsTrade[], grouping: Grouping, breakevenR: number): RepPoint[] {
  let seenR = 0;
  return performanceSeries(trades, grouping, breakevenR).map((p) => {
    const withR = p.trades.filter((t) => t.r !== null).length;
    seenR += withR;
    return {
      key: p.key,
      label: pointLabel(p.key, grouping),
      trades: p.trades.length,
      net: amount(p.net, withR),
      // The running total keeps the R it has gathered; no R yet is none, never 0R.
      cumulative: { r: seenR ? p.cumulative.r : null, usd: p.cumulative.money, pips: p.cumulative.pips },
      winRate: p.winRatePct,
      profitFactor: p.profitFactor,
      expectancy: p.expectancy,
      expectancyTrades: p.expectancyTrades,
      avgWinLoss: p.avgWinLoss,
    };
  });
}


export function reportsFigures(input: ReportsInput): ReportsFigures {
  const { trades, fills, openingBalance, drawdownFrom = null, breakevenR } = input;
  const s = reportStats(trades, breakevenR);
  const d = dayStats(trades, breakevenR);
  const labelOf = new Map(trades.map((t) => [t.id, dayLabel(t.day)]));
  const tradeOf = (i: number | null): RepTrade | null => {
    if (i === null) return null;
    const t = trades[i]!;
    return { id: t.id, label: dayLabel(t.day), amount: { r: t.r, usd: t.net, pips: t.pips } };
  };
  const repDay = (x: { day: string; net: StatAmount } | null): RepDay | null => {
    if (!x) return null;
    const withR = trades.filter((t) => t.day === x.day && t.r !== null).length;
    return { key: x.day, label: dayLabel(x.day), net: amount(x.net, withR) };
  };

  // The realised drawdown fill by fill, from the opening balance; after a reset, from it (Q81).
  const base = drawdownFrom ? drawdownFrom.opening : openingBalance;
  const ddTrades = drawdownFrom ? trades.filter((t) => t.closedAt.getTime() >= drawdownFrom.at.getTime()) : trades;
  let drawdown: RepDrawdown | null = null;
  if (base !== null && base > 0 && ddTrades.length) {
    const dd = maxDrawdown(realisedPoints(ddTrades, fills), base);
    const label = (id: string) => labelOf.get(id) ?? id;
    drawdown = {
      max: { r: s.withR ? dd.max.r : null, usd: dd.max.money, pips: dd.max.pips },
      maxPct: dd.maxPct,
      from: label(dd.from),
      trough: label(dd.trough),
      episodes: dd.episodes.length,
      averagePct: dd.average ? dd.average.pct : null,
      // After a reset the fall is measured on the trades since it, so the net is too (Q81).
      recoveryFactor: dd.max.money === 0 ? null : recoveryFactor(ddTrades.reduce((a, t) => a + t.net, 0), dd),
    };
  }

  // The daily drawdown: each trading day's worst realised dip ÷ its starting balance (Q53).
  let dailyDrawdown: RepDailyDrawdown | null = null;
  if (input.dayStartBalance && openingBalance !== null) {
    const days = tradeDays(trades, breakevenR).flatMap((day) => {
      const start = input.dayStartBalance!(day.trades[0]!.closedAt);
      if (start === null || !(start > 0)) return [];
      const realised = day.trades.map((t) => fills?.get(t.id) ?? { commission: t.commission, lots: t.lots, fills: [{ lots: t.lots, gross: null }, { lots: t.lots, gross: t.gross }] });
      return [{ day: day.day, startBalance: start, trades: realised }];
    });
    const dd = dailyDrawdowns(days, input.dailyStopPct ?? null);
    if (dd.max && dd.averagePct !== null) dailyDrawdown = { days: dd.days.length, worst: { label: dayLabel(dd.max.day), pct: dd.max.pct }, averagePct: dd.averagePct, dailyStopPct: dd.dailyStopPct, list: dd.days.map((x) => ({ label: dayLabel(x.day), pct: x.pct })) };
  }

  const series = { day: seriesOf(trades, "day", breakevenR), week: seriesOf(trades, "week", breakevenR), month: seriesOf(trades, "month", breakevenR) };
  const months = series.month;
  // By R over the months that have one; by money only when no month has an R (a consistent order).
  const anyR = months.some((m) => m.net.r !== null);
  const ranked = anyR ? months.filter((m) => m.net.r !== null).sort((a, b) => b.net.r! - a.net.r!) : [...months].sort((a, b) => b.net.usd - a.net.usd);
  const monthsWithR = months.filter((m) => m.net.r !== null);
  const headline = ranked.length
    ? {
        best: ranked[0]!,
        lowest: ranked.at(-1)!,
        average: {
          r: monthsWithR.length ? monthsWithR.reduce((a, m) => a + m.net.r!, 0) / monthsWithR.length : null,
          usd: months.reduce((a, m) => a + m.net.usd, 0) / months.length,
          pips: months.reduce((a, m) => a + m.net.pips, 0) / months.length,
        },
        months: months.length,
        ranked: ranked.length,
      }
    : null;

  return {
    stats: {
      trades: s.trades,
      withR: s.withR,
      wins: s.wins,
      breakevens: s.breakevens,
      losses: s.losses,
      net: amount(s.net, s.withR),
      gross: amount(s.gross, s.withR),
      commission: s.commission,
      swap: s.swap,
      volume: s.volume,
      winRatePct: s.winRatePct,
      profitFactor: s.profitFactor,
      avgWin: s.avgWin ? amount(s.avgWin, 1) : null,
      avgLoss: s.avgLoss ? amount(s.avgLoss, 1) : null,
      avgTrade: s.avgTrade ? { r: s.avgTrade.r, usd: s.avgTrade.money, pips: s.avgTrade.pips } : null,
      expectancyR: s.expectancyR,
      expectancyTrades: s.expectancyTrades,
      avgWinLossRatio: s.avgWinLossRatio,
      largestWin: tradeOf(s.largestWin),
      largestLoss: tradeOf(s.largestLoss),
      maxConsecutiveWins: s.maxConsecutiveWins,
      maxConsecutiveLosses: s.maxConsecutiveLosses,
      longs: s.longs,
      shorts: s.shorts,
      longWinRatePct: s.longWinRatePct,
      shortWinRatePct: s.shortWinRatePct,
      avgHold: s.avgHold,
      longestHoldMin: s.longestHoldMin,
      avgPlannedR: s.avgPlannedR,
      plannedRTrades: s.plannedRTrades,
    },
    days: {
      tradingDays: d.tradingDays,
      daysWithResult: d.daysWithResult,
      winningDays: d.winningDays,
      losingDays: d.losingDays,
      breakevenDays: d.breakevenDays,
      loggedDays: input.loggedDays ?? null,
      dayWinRatePct: d.dayWinRatePct,
      maxConsecutiveWinningDays: d.maxConsecutiveWinningDays,
      maxConsecutiveLosingDays: d.maxConsecutiveLosingDays,
      avgDay: dayAmount(d.avgDay),
      avgWinningDay: dayAmount(d.avgWinningDay),
      avgLosingDay: dayAmount(d.avgLosingDay),
      bestDay: repDay(d.bestDay),
      worstDay: repDay(d.worstDay),
      avgDailyVolume: d.avgDailyVolume,
    },
    drawdown,
    dailyDrawdown,
    series,
    headline,
    trades: trades.map((t) => ({ id: t.id, label: dayLabel(t.day), amount: { r: t.r, usd: t.net, pips: t.pips } })),
    daily: tradeDays(trades, breakevenR).map((day) => ({ key: day.day, label: dayLabel(day.day), trades: day.trades.length, net: amount(day.net, day.withR) })),
  };
}

/* --------------------------------------------------------------- Tag reports --------------------------------------------------------------- */

export interface RepTagRow {
  readonly value: string;
  /** The label shown (a model's name for the Model report). */
  readonly label: string;
  /** The bucket of trades with no value ("No window", "No session"). */
  readonly none: boolean;
  readonly trades: number;
  readonly withR: number;
  readonly winRatePct: number | null;
  readonly net: RepAmount;
  readonly avgWin: RepAmount | null;
  readonly avgLoss: RepAmount | null;
  readonly avgDailyVolume: number;
  /** Mistakes only; undefined with no baseline or no trade with an R. */
  readonly costR?: number;
}

export interface RepTagReport {
  readonly id: string;
  readonly label: string;
  /** Ranked by mistake cost (Mistakes) or by net. */
  readonly mistakes: boolean;
  readonly rows: readonly RepTagRow[];
  readonly symbols: readonly string[];
  readonly cross: Readonly<Record<string, Readonly<Record<string, { readonly trades: number; readonly winRatePct: number | null; readonly net: RepAmount }>>>>;
  readonly headline: {
    readonly best: string;
    readonly least: string;
    readonly mostActive: string;
    readonly bestWinRate: string;
    readonly ties: { readonly best: number; readonly least: number; readonly mostActive: number; readonly bestWinRate: number };
  } | null;
  readonly cleanAvgR?: number;
  readonly cleanTrades?: number;
}

export interface TagReportSpec {
  readonly id: string;
  readonly label: string;
  readonly mistakes?: boolean;
  /** A field reported like a tag (session, window, model), with an optional bucket for trades with none. */
  readonly valuesOf?: (t: AnalyticsTrade) => readonly string[];
  readonly noneLabel?: string;
  /** The label of a value (a model's name). */
  readonly labelOf?: (value: string) => string;
}

export function tagReportFigures(trades: readonly AnalyticsTrade[], spec: TagReportSpec, breakevenR: number): RepTagReport {
  const r = tagReport(trades, spec.id, { breakevenR, mistakes: spec.mistakes, noneLabel: spec.noneLabel, valuesOf: spec.valuesOf });
  const label = (v: string, none: boolean) => (none ? v : (spec.labelOf?.(v) ?? v));
  return {
    id: spec.id,
    label: spec.label,
    mistakes: Boolean(spec.mistakes),
    rows: r.rows.map((x) => ({
      value: x.value,
      label: label(x.value, x.none),
      none: x.none,
      trades: x.trades,
      withR: x.withR,
      winRatePct: x.winRatePct,
      net: amount(x.net, x.withR),
      avgWin: x.avgWin ? amount(x.avgWin, 1) : null,
      avgLoss: x.avgLoss ? amount(x.avgLoss, 1) : null,
      avgDailyVolume: x.avgDailyVolume,
      ...(x.costR !== undefined ? { costR: x.costR } : {}),
    })),
    symbols: r.symbols,
    cross: Object.fromEntries(
      Object.entries(r.cross).map(([tag, cells]) => [
        tag,
        Object.fromEntries(Object.entries(cells).map(([sym, c]) => [sym, { trades: c.trades, winRatePct: c.winRatePct, net: { r: c.winRatePct === null ? null : c.net.r, usd: c.net.money, pips: c.net.pips } }])),
      ]),
    ),
    headline: r.headline
      ? { best: r.headline.best.value, least: r.headline.least.value, mostActive: r.headline.mostActive.value, bestWinRate: r.headline.bestWinRate.value, ties: r.headline.ties }
      : null,
    ...(r.cleanAvgR !== undefined ? { cleanAvgR: r.cleanAvgR } : {}),
    ...(r.cleanTrades !== undefined ? { cleanTrades: r.cleanTrades } : {}),
  };
}
