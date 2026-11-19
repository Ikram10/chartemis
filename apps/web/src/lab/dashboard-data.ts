import type { CumulativePoint } from "@/components/charts/cumulative-r-chart";
import type { BalancePoint, DailyPoint, DrawdownPoint, DurationPoint, TimePoint } from "@/components/charts/series-charts";
import type { CalendarDay } from "@/components/month-calendar";
import { resultOf } from "@/components/result-badge";
import { sumAmounts, valueIn, type ViewMode } from "@/lib/view-mode";
import { amountOf, FIXTURE_TRADES, STARTING_BALANCE, type FixtureTrade } from "./fixtures";
import { calendarDays, FIXTURE_TODAY, journalHeatMap } from "./system-data";
import type { HeatMapCell } from "@/components/heat-map";

/**
 * Dashboard data from the fixture month, in the unit of the active view mode. Win, loss and
 * breakeven always come from net R; only the amounts change with the mode. Sums stay unrounded.
 */

const ctx = { startingBalance: STARTING_BALANCE };
const valueOf = (t: FixtureTrade, mode: ViewMode) => valueIn(amountOf(t), mode, ctx);
const dayOf = (t: FixtureTrade) => Number(t.day.split(" ")[0]);

/** The month's net result in the unit shown. */
export function netIn(mode: ViewMode, trades: readonly FixtureTrade[] = FIXTURE_TRADES): number {
  return valueIn(sumAmounts(trades.map(amountOf)), mode, ctx);
}

/** Average win and average loss in the unit shown (breakevens left out), as positive amounts. */
export function averagesIn(mode: ViewMode, trades: readonly FixtureTrade[] = FIXTURE_TRADES) {
  const avg = (result: "win" | "loss") => {
    const picked = trades.filter((t) => resultOf(t.r) === result).map((t) => valueOf(t, mode));
    return Math.abs(picked.reduce((a, b) => a + b, 0) / picked.length);
  };
  return { win: avg("win"), loss: avg("loss") };
}

/** Gross profit and gross loss in the unit shown (breakevens left out), as positive amounts. */
export function grossIn(mode: ViewMode, trades: readonly FixtureTrade[] = FIXTURE_TRADES) {
  const sum = (result: "win" | "loss") =>
    Math.abs(trades.filter((t) => resultOf(t.r) === result).reduce((s, t) => s + valueOf(t, mode), 0));
  return { profit: sum("win"), loss: sum("loss") };
}

/** Net result per traded day. */
export function dailyIn(mode: ViewMode, trades: readonly FixtureTrade[] = FIXTURE_TRADES): DailyPoint[] {
  const days = new Map<string, { day: string; r: number; value: number; trades: number }>();
  for (const t of trades) {
    const d = days.get(t.day) ?? { day: t.day, r: 0, value: 0, trades: 0 };
    days.set(t.day, { day: t.day, r: d.r + t.r, value: d.value + valueOf(t, mode), trades: d.trades + 1 });
  }
  return [...days.values()];
}

/** Running total after each trade, from a zero origin. */
export function cumulativeIn(mode: ViewMode, trades: readonly FixtureTrade[] = FIXTURE_TRADES): CumulativePoint[] {
  let total = 0;
  return [
    { day: "Start", r: 0, value: 0, cumulative: 0 },
    ...trades.map((t) => {
      const value = valueOf(t, mode);
      total += value;
      return { day: t.day, r: t.r, value, cumulative: total };
    }),
  ];
}

/** Distance below the running peak of the cumulative result, in the unit shown. */
export function drawdownIn(mode: ViewMode): DrawdownPoint[] {
  let peak = 0;
  return cumulativeIn(mode).map((p) => {
    peak = Math.max(peak, p.cumulative);
    return { day: p.day, drawdown: p.cumulative - peak };
  });
}

/** Each trade by open time. */
export function timeIn(mode: ViewMode, trades: readonly FixtureTrade[] = FIXTURE_TRADES): TimePoint[] {
  return trades.map((t) => {
    const [h, m] = t.time.split(":").map(Number) as [number, number];
    return { label: t.day, hour: h + m / 60, r: t.r, value: valueOf(t, mode) };
  });
}

/** Each trade by duration. */
export function durationIn(mode: ViewMode, trades: readonly FixtureTrade[] = FIXTURE_TRADES): DurationPoint[] {
  return trades.map((t) => ({ label: t.day, minutes: t.durationMin, r: t.r, value: valueOf(t, mode) }));
}

/** Calendar days with the amount in the unit shown. */
export function calendarIn(mode: ViewMode, trades: readonly FixtureTrade[] = FIXTURE_TRADES, gross = false): Record<number, CalendarDay> {
  const days = { ...calendarDays() };
  const values = new Map<number, number>();
  // Gross (before costs) exists in $, % and pips only; R is always net.
  const amount = (t: FixtureTrade) => (gross ? valueIn({ r: t.r, usd: t.gross, pips: t.pips }, mode, ctx) : valueOf(t, mode));
  for (const t of trades) values.set(dayOf(t), (values.get(dayOf(t)) ?? 0) + amount(t));
  for (const [day, value] of values) days[day] = { ...days[day], value };
  return days;
}

/**
 * Account balance after each trade. A balance is money, so R and pips modes show dollars;
 * % shows the balance as a share of the starting balance (100% at the start).
 */
export function balanceIn(mode: ViewMode, trades: readonly FixtureTrade[] = FIXTURE_TRADES): { points: BalancePoint[]; start: number } {
  const scale = (usd: number) => (mode === "percent" ? (usd / STARTING_BALANCE) * 100 : usd);
  return {
    start: scale(STARTING_BALANCE),
    points: [{ day: "Start", balance: scale(STARTING_BALANCE) }, ...trades.map((t) => ({ day: t.day, balance: scale(t.balanceAfter) }))],
  };
}

/** The most recent closed trades, newest first. */
export function recentTrades(count = 6, trades: readonly FixtureTrade[] = FIXTURE_TRADES): FixtureTrade[] {
  return [...trades].sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1)).slice(0, count);
}

/** Days and net result of the month, for the calendar header ("Monthly stats"). */
export function monthStatsIn(mode: ViewMode) {
  return { net: netIn(mode), days: dailyIn(mode).length };
}

/**
 * Progress heat map from Monday 31 Aug to today (three months, as wide as the card allows), like
 * TradeZella's multi-month view. The account
 * starts on 2 Nov, so the earlier weeks are empty; November shows the journaled days.
 */
export function progressHeatMap(): HeatMapCell[] {
  const november = new Map(journalHeatMap().map((c) => [c.date, c]));
  const cells: HeatMapCell[] = [];
  for (let d = new Date(Date.UTC(2026, 7, 31)); d <= new Date(Date.UTC(2026, 10, FIXTURE_TODAY)); d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
    cells.push(november.get(date) ?? { date, value: 0, label: `${label}: no entry` });
  }
  return cells;
}
