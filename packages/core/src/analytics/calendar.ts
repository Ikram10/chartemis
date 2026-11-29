/**
 * The year calendar (design-direction §2.8 "Calendar"): each month a Monday-first grid of weeks.
 * A day with no trades stays blank (null result and net). A day's result is decided on its summed
 * net R (Q46); a day whose trades all lack R has no result.
 */

import { DEFAULT_BREAKEVEN_R } from "../trade/r";
import { sumAmount, type StatAmount } from "../stats/period";
import { dayResult, type TradeResult } from "../stats/result";
import { daysInMonth, MONTH_NAMES, weekdayOf } from "./dates";
import { netOf, type AnalyticsTrade } from "./trade";

export interface CalendarCell {
  readonly date: string;
  readonly dayOfMonth: number;
  readonly result: TradeResult | null;
  readonly net: StatAmount | null;
  readonly trades: number;
}

export interface CalendarMonth {
  readonly month: number;
  readonly label: string;
  /** Monday-first weeks; null = padding outside the month. */
  readonly weeks: (CalendarCell | null)[][];
}

const pad = (n: number) => String(n).padStart(2, "0");

export function monthCalendar(trades: readonly AnalyticsTrade[], year: number, month: number, breakevenR: number = DEFAULT_BREAKEVEN_R): CalendarMonth {
  const byDay = new Map<string, AnalyticsTrade[]>();
  for (const t of trades) byDay.set(t.day, [...(byDay.get(t.day) ?? []), t]);
  const first = `${year}-${pad(month)}-01`;
  const cells: (CalendarCell | null)[] = Array.from({ length: weekdayOf(first) }, () => null);
  for (let d = 1; d <= daysInMonth(year, month); d++) {
    const date = `${year}-${pad(month)}-${pad(d)}`;
    const list = byDay.get(date) ?? [];
    cells.push({
      date,
      dayOfMonth: d,
      result: list.length ? dayResult(list.map((t) => t.r), breakevenR) : null,
      net: list.length ? sumAmount(list.map(netOf)) : null,
      trades: list.length,
    });
  }
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  return { month, label: MONTH_NAMES[month - 1]!, weeks };
}

export function yearCalendar(trades: readonly AnalyticsTrade[], year: number, breakevenR: number = DEFAULT_BREAKEVEN_R): CalendarMonth[] {
  return Array.from({ length: 12 }, (_, i) => monthCalendar(trades, year, i + 1, breakevenR));
}
