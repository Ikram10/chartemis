/**
 * Trades grouped into days and Monday-start weeks for the Day and Week views (Phase 4B-iii-b-2).
 * Pure, so it is tested on the fixture month.
 *
 * - A trade belongs to the day it **closed** in the user's zone, as on the Dashboard (Q126 open:
 *   close day or open day). A missed trade has no close and isn't in any period's figures.
 * - Only live trades count in the figures (missed and sample trades are filtered first, 4A note).
 * - Each trade's result uses its own account's breakeven; a day's result is its summed net R
 *   against the band the selected accounts share, else ±0.1R (as `kpiFigures` on the Dashboard).
 * - A trade with no R counts in the trade count and in money only. Money and % follow the
 *   selection, as the Dashboard: with accounts in different currencies there is none (Q93).
 */
import { pairLabel } from "@/lib/format";
import { addDays, dateKeyIn, DEFAULT_BREAKEVEN_R, dayResult, resultCounts, weekdayOf } from "@chartemis/core";
import type { Currency } from "@/lib/accounts/model";
import type { TradeListRow } from "./mapping";

export interface PeriodAccount {
  readonly id: string;
  readonly currency: Currency;
  readonly breakevenR: number;
  /** The % view divides by the accounts' summed base balance, as the Dashboard. */
  readonly startBalance: number;
}

export interface PeriodFigures {
  readonly trades: number;
  /** Missed trades in the period: listed, never in the figures. */
  readonly missed: number;
  /** What % divides by (the accounts' summed base balance). */
  readonly startBalance: number;
  /** Trades with an R: the base of every R and result figure. */
  readonly withR: number;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  readonly netR: number | null;
  readonly netMoney: number | null;
  readonly netPct: number | null;
  readonly grossMoney: number | null;
  /** Null when the trades are priced in different steps (pips and ticks): never added (V1.2 P0-2). */
  readonly grossPips: number | null;
  readonly commission: number | null;
  readonly swap: number | null;
  /** Null when the trades are sized in different units (lots and contracts): never added (V1.2 P0-2). */
  readonly volume: number | null;
  /** The shared size unit ("lot") and price step ("pip") when there is one. */
  readonly sizeUnit: string | null;
  readonly stepName: string | null;
  /** The units and steps a mixed period holds, sorted, for its reason ("lots and contracts"); empty when it shares one. */
  readonly mixedUnits: readonly string[];
  readonly mixedSteps: readonly string[];
  /** Wins over trades with a result; null with none. */
  readonly winRatePct: number | null;
  /** Net R of the wins ÷ net R of the losses; null with no loss. */
  readonly profitFactor: number | null;
  /** The period's result on its summed net R; null with no R. */
  readonly result: "win" | "breakeven" | "loss" | null;
  readonly currency: Currency | null;
}

export interface CurvePoint {
  readonly time: string;
  readonly label: string;
  /** Running net R of the trades with R; null until one has closed. */
  readonly r: number | null;
  readonly money: number;
  readonly pips: number;
}

export interface LiveDay {
  /** "2026-11-19" in the user's zone. */
  readonly key: string;
  /** "Thu, 19 Nov 2026" */
  readonly dateLabel: string;
  readonly figures: PeriodFigures;
  /** All of the day's trades, newest first (missed ones included, marked in the table). */
  readonly rows: readonly TradeListRow[];
  /** The running result at each close, from 0 at the day's first open. */
  readonly curve: readonly CurvePoint[];
}

export interface LiveWeekDay {
  readonly key: string;
  /** "Mon 16" */
  readonly label: string;
  readonly short: string;
  readonly trades: number;
  readonly figures: PeriodFigures | null;
}

export interface LiveWeek {
  /** The Monday's key. */
  readonly key: string;
  /** "16 – 20 Nov 2026" */
  readonly label: string;
  /** Monday to Friday, plus a weekend day that has trades. */
  readonly days: readonly LiveWeekDay[];
  readonly figures: PeriodFigures;
  readonly rows: readonly TradeListRow[];
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

export function periodFigures(rows: readonly TradeListRow[], accounts: readonly PeriodAccount[]): PeriodFigures {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const live = rows.filter((t) => t.tradeType === "live" && t.net !== null);
  const currencies = new Set(accounts.map((a) => a.currency));
  const thresholds = new Set(accounts.map((a) => a.breakevenR));
  const band = thresholds.size === 1 ? [...thresholds][0]! : DEFAULT_BREAKEVEN_R;
  // Each trade on its own account's breakeven (core `resultCounts`).
  const c = resultCounts(live.map((t) => ({ r: t.r, breakevenR: byId.get(t.accountId)?.breakevenR ?? DEFAULT_BREAKEVEN_R })));
  const oneCurrency = currencies.size === 1 && live.length > 0;
  const netMoney = oneCurrency ? sum(live.map((t) => t.net!)) : null;
  const start = sum(accounts.map((a) => a.startBalance));
  const units = new Set(live.map((t) => t.sizeUnit ?? "lot"));
  const steps = new Set(live.map((t) => t.stepName ?? "pip"));
  return {
    trades: live.length,
    missed: rows.filter((t) => t.tradeType === "missed").length,
    startBalance: start,
    withR: c.withR,
    wins: c.wins,
    breakevens: c.breakevens,
    losses: c.losses,
    netR: c.netR,
    netMoney,
    netPct: netMoney !== null && start > 0 ? (netMoney / start) * 100 : null,
    grossMoney: oneCurrency ? sum(live.map((t) => t.gross ?? 0)) : null,
    grossPips: steps.size <= 1 ? sum(live.map((t) => t.pips ?? 0)) : null,
    commission: oneCurrency ? sum(live.map((t) => t.commission)) : null,
    swap: oneCurrency ? sum(live.map((t) => t.swap)) : null,
    volume: units.size <= 1 ? sum(live.map((t) => t.lots ?? 0)) : null,
    sizeUnit: units.size === 1 ? [...units][0]! : units.size === 0 ? "lot" : null,
    stepName: steps.size === 1 ? [...steps][0]! : steps.size === 0 ? "pip" : null,
    mixedUnits: units.size > 1 ? [...units].sort() : [],
    mixedSteps: steps.size > 1 ? ["pip", "tick", "point"].filter((x) => steps.has(x)) : [],
    winRatePct: c.winRatePct,
    profitFactor: c.profitFactor,
    result: dayResult(live.map((t) => t.r), band),
    currency: currencies.size === 1 ? [...currencies][0]! : null,
  };
}

const longDate = (key: string) => {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
};
const shiftKey = addDays;
const SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const clock = (iso: string, timeZone: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(new Date(iso));

/** The day a trade belongs to: its close (or, for a missed trade, its planned time) in the user's zone. */
export const dayKeyOf = (t: TradeListRow, timeZone: string) => dateKeyIn(new Date(t.closedAt ?? t.openedAt), timeZone);

/** Trading days, newest first. */
export function tradingDays(rows: readonly TradeListRow[], accounts: readonly PeriodAccount[], timeZone: string): LiveDay[] {
  const byDay = new Map<string, TradeListRow[]>();
  for (const t of rows) {
    const k = dayKeyOf(t, timeZone);
    byDay.set(k, [...(byDay.get(k) ?? []), t]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([key, dayRows]) => {
      const newestFirst = [...dayRows].sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1));
      const closes = dayRows.filter((t) => t.tradeType === "live" && t.closedAt && t.net !== null).sort((a, b) => (a.closedAt! < b.closedAt! ? -1 : 1));
      const firstOpen = [...closes].sort((a, b) => (a.openedAt < b.openedAt ? -1 : 1))[0];
      // An overnight trade opened the day before: the curve starts at the day's midnight instead.
      const sameDay = firstOpen && dateKeyIn(new Date(firstOpen.openedAt), timeZone) === key;
      const curve: CurvePoint[] = firstOpen ? [{ time: sameDay ? clock(firstOpen.openedAt, timeZone) : "00:00", label: sameDay ? "First entry" : "Day start (a trade opened the day before)", r: null, money: 0, pips: 0 }] : [];
      let r: number | null = null;
      let money = 0;
      let pips = 0;
      closes.forEach((t, i) => {
        if (t.r !== null) r = (r ?? 0) + t.r;
        money += t.net!;
        pips += t.pips ?? 0;
        curve.push({ time: clock(t.closedAt!, timeZone), label: `${pairLabel(t.symbol)} closed${closes.length > 1 ? ` (${i + 1} of ${closes.length})` : ""}`, r, money, pips });
      });
      return { key, dateLabel: longDate(key), figures: periodFigures(dayRows, accounts), rows: newestFirst, curve };
    });
}

/** The month a day or week is listed under: a week goes with its Monday. */
const monthOf = (x: { readonly key: string }) => x.key.slice(0, 7);

export interface MonthPage<T> {
  readonly items: readonly T[];
  /** "2026-11" */
  readonly month: string;
  /** The nearest months with trades on either side; null at an end. */
  readonly earlier: string | null;
  readonly later: string | null;
}

/**
 * One month of days or weeks (readiness plan 3.4), so a long history never fills the page: the month
 * asked for, else the nearest earlier one with trades, else the newest. `items` come newest first.
 */
export function monthPage<T extends { readonly key: string }>(items: readonly T[], asked?: string): MonthPage<T> {
  const months = [...new Set(items.map(monthOf))];
  const found = asked && /^\d{4}-\d{2}$/.test(asked) ? months.findIndex((m) => m <= asked) : -1;
  const at = Math.max(found, 0);
  const month = months[at] ?? "";
  return { items: items.filter((x) => monthOf(x) === month), month, earlier: months[at + 1] ?? null, later: months[at - 1] ?? null };
}

/**
 * The Monday from which a capped history is whole. It keeps the newest closes, so a trade closed before
 * its oldest one may be missing: that close's week, and every one before it, isn't whole. Pass the whole
 * read, before any filter. Missed and sample trades are read whole, so they never say where it stops.
 */
export function firstWholeWeek(read: readonly { readonly closedAt: string | Date | null; readonly tradeType?: string }[], timeZone: string): string | null {
  let oldest = Infinity;
  for (const t of read) if ((t.tradeType ?? "live") === "live" && t.closedAt) oldest = Math.min(oldest, new Date(t.closedAt).getTime());
  if (oldest === Infinity) return null;
  const day = dateKeyIn(new Date(oldest), timeZone);
  return shiftKey(day, 7 - weekdayOf(day));
}

/** Monday-start weeks, newest first. */
export function tradingWeeks(rows: readonly TradeListRow[], accounts: readonly PeriodAccount[], timeZone: string): LiveWeek[] {
  const byWeek = new Map<string, TradeListRow[]>();
  for (const t of rows) {
    const day = dayKeyOf(t, timeZone);
    const monday = shiftKey(day, -weekdayOf(day));
    byWeek.set(monday, [...(byWeek.get(monday) ?? []), t]);
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([monday, weekRows]) => {
      const days: LiveWeekDay[] = [];
      for (let i = 0; i < 7; i++) {
        const key = shiftKey(monday, i);
        const dayRows = weekRows.filter((t) => dayKeyOf(t, timeZone) === key);
        const live = dayRows.filter((t) => t.tradeType === "live" && t.net !== null);
        // Weekends show only when they carry live trades (UK trading week, design-direction §4).
        if (i >= 5 && !live.length) continue;
        days.push({ key, label: `${SHORT[i]} ${Number(key.slice(8))}`, short: SHORT[i]!, trades: live.length, figures: live.length ? periodFigures(dayRows, accounts) : null });
      }
      const friday = shiftKey(monday, 4);
      const sameMonth = monday.slice(0, 7) === friday.slice(0, 7);
      const month = (k: string) => new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(`${k}T00:00:00Z`));
      const label = `${Number(monday.slice(8))}${sameMonth ? "" : ` ${month(monday)}`} – ${Number(friday.slice(8))} ${month(friday)} ${friday.slice(0, 4)}`;
      // Oldest first inside a week, as its tiles and bars run Monday to Friday.
      return { key: monday, label, days, figures: periodFigures(weekRows, accounts), rows: [...weekRows].sort((a, b) => (a.openedAt < b.openedAt ? -1 : 1)) };
    });
}
