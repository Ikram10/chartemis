/**
 * The Calendar report's view (Phase 5D, design-direction §2.8 "Calendar"): a year of Monday-first
 * months and one month in detail, from any closed trades. Pure, so the lab (fixture month) and the
 * app (the analytics dataset) share it. A trade sits on the day it **closed** (Q126 open; feature-parity
 * "closed trades on close day"). A day's result is on its summed net R (Q46); a day whose trades
 * have no R has no result and no colour, but keeps its money and pips.
 */
import { monthCalendar, MONTH_NAMES, type AnalyticsTrade } from "@chartemis/core";
import type { RepAmount } from "./figures";

export interface RepCalendarCell {
  readonly date: string;
  readonly dayOfMonth: number;
  readonly result: "win" | "loss" | "breakeven" | null;
  /** Null on a day with no trades. R is null when no trade that day has one. */
  readonly net: RepAmount | null;
  /** Before costs; R is gross ÷ each trade's own risk. */
  readonly gross: RepAmount | null;
  readonly trades: number;
  readonly journaled: boolean;
}

export interface RepCalendarMonth {
  readonly month: number;
  readonly label: string;
  readonly weeks: readonly (readonly (RepCalendarCell | null)[])[];
}

export interface CalendarView {
  readonly year: number;
  /** The month shown in detail, 1–12. */
  readonly month: number;
  readonly monthLabel: string;
  /** Day of the shown month to mark as today, when the month is the current one. */
  readonly today?: number;
  readonly months: readonly RepCalendarMonth[];
  /** The shown month's totals; null with no trades in it. */
  readonly monthNet: RepAmount | null;
  readonly monthGross: RepAmount | null;
  /** Links; without them the controls are drawn but inert (lab). */
  readonly nav?: {
    readonly prevYear: string;
    readonly nextYear: string;
    readonly prevMonth: string;
    readonly nextMonth: string;
    readonly currentMonth: string;
    /** Each month of the shown year (index 0 = January). */
    readonly months: readonly string[];
  };
}

export interface CalendarViewInput {
  readonly year: number;
  readonly month: number;
  /** Today's day key in the user's zone. */
  readonly today: string;
  readonly breakevenR: number;
  readonly journaled?: ReadonlySet<string>;
  /** A link to a year and month (keeps the page's filters); omit for none. */
  readonly href?: (year: number, month: number) => string;
}

const sumOf = (trades: readonly AnalyticsTrade[], pick: (t: AnalyticsTrade) => { r: number | null; usd: number; pips: number }): RepAmount | null => {
  if (!trades.length) return null;
  let r = 0;
  let anyR = false;
  let usd = 0;
  let pips = 0;
  for (const t of trades) {
    const a = pick(t);
    if (a.r !== null) {
      r += a.r;
      anyR = true;
    }
    usd += a.usd;
    pips += a.pips;
  }
  return { r: anyR ? r : null, usd, pips };
};
const netOf = (t: AnalyticsTrade) => ({ r: t.r, usd: t.net, pips: t.pips });
const grossOf = (t: AnalyticsTrade) => ({ r: t.r !== null && t.risk ? t.gross / t.risk : null, usd: t.gross, pips: t.pips });

const shift = (year: number, month: number, by: number) => {
  const i = year * 12 + (month - 1) + by;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
};

export function calendarView(trades: readonly AnalyticsTrade[], input: CalendarViewInput): CalendarView {
  const { year, month, today, breakevenR, journaled = new Set<string>() } = input;
  const byDay = new Map<string, AnalyticsTrade[]>();
  for (const t of trades) byDay.set(t.day, [...(byDay.get(t.day) ?? []), t]);
  const months = Array.from({ length: 12 }, (_, i): RepCalendarMonth => {
    const m = monthCalendar(trades, year, i + 1, breakevenR);
    return {
      month: m.month,
      label: m.label,
      weeks: m.weeks.map((w) =>
        w.map((c) => {
          if (!c) return null;
          const list = byDay.get(c.date) ?? [];
          return { date: c.date, dayOfMonth: c.dayOfMonth, result: c.result, net: sumOf(list, netOf), gross: sumOf(list, grossOf), trades: c.trades, journaled: journaled.has(c.date) };
        }),
      ),
    };
  });
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  const inMonth = trades.filter((t) => t.day.startsWith(prefix));
  const href = input.href;
  const prev = shift(year, month, -1);
  const next = shift(year, month, 1);
  const [ty, tm] = today.split("-").map(Number) as [number, number];
  return {
    year,
    month,
    monthLabel: MONTH_NAMES[month - 1]!,
    ...(today.startsWith(prefix) ? { today: Number(today.slice(8, 10)) } : {}),
    months,
    monthNet: sumOf(inMonth, netOf),
    monthGross: sumOf(inMonth, grossOf),
    ...(href
      ? {
          nav: {
            prevYear: href(year - 1, month),
            nextYear: href(year + 1, month),
            prevMonth: href(prev.year, prev.month),
            nextMonth: href(next.year, next.month),
            currentMonth: href(ty, tm),
            months: Array.from({ length: 12 }, (_, i) => href(year, i + 1)),
          },
        }
      : {}),
  };
}
