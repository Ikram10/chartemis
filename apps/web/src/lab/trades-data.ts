import { parseWallTime, periodStats as corePeriodStats, TZ_UK, type StatAmount, type StatTrade } from "@chartemis/core";
import { sumAmounts, valueIn, type Amount, type ViewMode } from "@/lib/view-mode";
import { FIXTURE_SECTIONS } from "./fixture-review";
import { amountOf, FIXTURE_TRADES, STARTING_BALANCE, type FixtureTrade } from "./fixtures";
import { FIXTURE_TODAY } from "./system-data";
import { slugOf, tradePage, type TradePageData } from "./trade-page-data";

/**
 * Trades page data (design-direction §2.3) from the fixture month: day cards, Monday-start
 * week cards and the trade table. Win, loss and breakeven are decided on unrounded net R
 * (±0.1R); sums stay unrounded and are rounded only for display.
 */

const ctx = { startingBalance: STARTING_BALANCE };
export const inMode = (amount: Amount, mode: ViewMode) => valueIn(amount, mode, ctx);

const dayOfMonth = (t: FixtureTrade) => Number(t.day.split(" ")[0]);
/** The trade's own $ → R rate (net R ÷ net $), so gross R shares net R's unrounded risk. */
const rPerUsdOf = (t: FixtureTrade) => (t.net === 0 ? 1 / t.risk : t.r / t.net);

/** One fixture trade with its Trade page data, for the rows of the tables. */
export interface TradeRow {
  readonly fixture: FixtureTrade;
  readonly page: TradePageData;
  readonly slug: string;
}

export const TRADE_ROWS: readonly TradeRow[] = FIXTURE_TRADES.map((fixture) => ({
  fixture,
  page: tradePage(slugOf(fixture.day))!,
  slug: slugOf(fixture.day),
}));

export interface PeriodStats {
  readonly trades: number;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  readonly net: Amount;
  /** Before commission and swap. */
  readonly gross: Amount;
  /**
   * Commission in dollars, as a positive amount. Shown in $ in every mode (masked in privacy), like
   * a balance. The fixtures carry no swap; add it here when trades do (Phase 4).
   */
  readonly commission: number;
  /** Lots traded. */
  readonly volume: number;
  /** Wins over all trades, breakevens counted in the total (fixtures.md: 5 of 12 = 42%). */
  readonly winRatePct: number;
  /** Net R of the wins over net R of the losses, breakevens left out; null when there is no loss to divide by. */
  readonly profitFactor: number | null;
}

/** A core amount in the lab's units ($ is the account currency, USD). */
export const labAmount = (a: StatAmount): Amount => ({ r: a.r, usd: a.money, pips: a.pips });

export const ukAt = (wall: string) => {
  const p = parseWallTime(wall, TZ_UK);
  if (!p.ok) throw new Error(`Fixture time "${wall}" is not a UK time`);
  return p.at;
};

/**
 * A fixture trade as core stats read it. Risk is the trade's own $ → R rate (net ÷ net R), so gross R
 * shares net R's unrounded risk, as the lab always did.
 */
export function statTradeOf(t: FixtureTrade): StatTrade {
  return {
    r: t.r,
    risk: t.net === 0 ? t.risk : t.net / t.r,
    net: t.net,
    gross: t.gross,
    commission: t.commission,
    swap: 0,
    lots: t.lots,
    pips: t.pips,
    direction: t.direction === "Long" ? "long" : "short",
    openedAt: ukAt(t.openedAt),
    closedAt: ukAt(`${t.openedAt.slice(0, 10)}T${t.closedAt}`),
  };
}

export function periodStats(trades: readonly FixtureTrade[]): PeriodStats {
  const s = corePeriodStats(trades.map(statTradeOf));
  return {
    trades: s.trades,
    wins: s.wins,
    breakevens: s.breakevens,
    losses: s.losses,
    net: labAmount(s.net),
    gross: labAmount(s.gross),
    commission: s.commission,
    volume: s.volume,
    winRatePct: s.winRatePct ?? 0,
    profitFactor: s.profitFactor,
  };
}

/** A point of a day's running result, known from the fills (entry ≈ −costs, each exit, close = net). */
export interface CurvePoint extends Amount {
  readonly time: string;
  readonly label: string;
}

/**
 * The day's running result, trade after trade: each trade's fill points offset by the trades
 * closed before it. R uses each trade's own risk. The minute path needs price data (Phase 4).
 */
export function dayCurve(rows: readonly TradeRow[]): CurvePoint[] {
  let offset: Amount = { r: 0, usd: 0, pips: 0 };
  const points: CurvePoint[] = [];
  for (const { fixture, page } of rows) {
    // The trade's own $ → R rate, so the close lands exactly on its net R (risk is unrounded there).
    const rPerUsd = rPerUsdOf(fixture);
    for (const p of page.running) {
      points.push({ time: p.time, label: p.label, usd: offset.usd + p.usd, r: offset.r + p.usd * rPerUsd, pips: offset.pips + p.pips });
    }
    offset = sumAmounts([offset, amountOf(fixture)]);
  }
  return points;
}

export interface TradingDay {
  /** "19 Nov" */
  readonly day: string;
  readonly dayOfMonth: number;
  /** "Thu, 19 Nov 2026" */
  readonly dateLabel: string;
  readonly rows: readonly TradeRow[];
  readonly stats: PeriodStats;
  readonly curve: readonly CurvePoint[];
  /** A day journal exists (fixtures.md: every trading day before today). */
  readonly journaled: boolean;
}

const dateOf = (dom: number) => new Date(Date.UTC(2026, 10, dom));
const longDate = (dom: number) =>
  dateOf(dom).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Trading days, newest first. */
export function tradingDays(): TradingDay[] {
  const byDay = new Map<number, TradeRow[]>();
  for (const row of TRADE_ROWS) {
    const dom = dayOfMonth(row.fixture);
    byDay.set(dom, [...(byDay.get(dom) ?? []), row]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => b - a)
    .map(([dom, rows]) => ({
      day: rows[0]!.fixture.day,
      dayOfMonth: dom,
      dateLabel: longDate(dom),
      rows,
      stats: periodStats(rows.map((r) => r.fixture)),
      curve: dayCurve(rows),
      journaled: dom < FIXTURE_TODAY,
    }));
}

export interface Discipline {
  /** Mean of the graded sections' pass rates, 0–100, unrounded; null with no reviewed trade. */
  readonly score: number | null;
  /** Pass rate per graded section (I–V in the templates), unrounded. */
  readonly starPassRatesPct: readonly number[];
  readonly reviewed: number;
}

/** Discipline score (master-plan §1): the graded sections' pass rates over the reviewed trades. */
export function disciplineScore(trades: readonly FixtureTrade[]): Discipline {
  const reviewed = trades.filter((t) => t.reviewed);
  if (!reviewed.length) return { score: null, starPassRatesPct: [], reviewed: 0 };
  const rates = FIXTURE_SECTIONS.map(({ star }) => (reviewed.filter((t) => !t.failedStars.includes(star)).length / reviewed.length) * 100);
  return { score: rates.reduce((a, b) => a + b, 0) / rates.length, starPassRatesPct: rates, reviewed: reviewed.length };
}

export interface WeekDay {
  /** "Mon 2" */
  readonly label: string;
  readonly short: string;
  readonly dayOfMonth: number;
  readonly trades: number;
  /** Net R decides the colour; null on a day without trades. */
  readonly r: number | null;
  readonly net: Amount | null;
}

export interface TradingWeek {
  /** Day of month of the Monday. */
  readonly monday: number;
  /** "16 – 20 Nov 2026" */
  readonly label: string;
  /** Monday to Friday (Ikram, 18 Nov: weekends never carry trades). */
  readonly days: readonly WeekDay[];
  readonly rows: readonly TradeRow[];
  readonly stats: PeriodStats;
  readonly discipline: Discipline;
}

const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;
const mondayOf = (dom: number) => dom - ((dateOf(dom).getUTCDay() + 6) % 7);

/** Monday-start weeks of the fixture month, newest first. */
export function tradingWeeks(): TradingWeek[] {
  const mondays = [...new Set(TRADE_ROWS.map((r) => mondayOf(dayOfMonth(r.fixture))))].sort((a, b) => b - a);
  return mondays.map((monday) => {
    const rows = TRADE_ROWS.filter((r) => mondayOf(dayOfMonth(r.fixture)) === monday);
    const days = WEEKDAY_SHORT.map((short, i): WeekDay => {
      const dom = monday + i;
      const dayTrades = rows.filter((r) => dayOfMonth(r.fixture) === dom).map((r) => r.fixture);
      const net = dayTrades.length ? sumAmounts(dayTrades.map(amountOf)) : null;
      return { label: `${short} ${dom}`, short, dayOfMonth: dom, trades: dayTrades.length, r: net?.r ?? null, net };
    });
    return {
      monday,
      label: `${monday} – ${monday + 4} Nov 2026`,
      days,
      rows,
      stats: periodStats(rows.map((r) => r.fixture)),
      discipline: disciplineScore(rows.map((r) => r.fixture)),
    };
  });
}

/** The table view: every trade, newest first. */
export const tableRows = (): TradeRow[] => [...TRADE_ROWS].sort((a, b) => (a.fixture.openedAt < b.fixture.openedAt ? 1 : -1));
