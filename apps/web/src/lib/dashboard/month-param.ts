/**
 * The Dashboard calendar's month in the URL (`?month=YYYY-MM`, Phase 5B): it opens on the current
 * month, or on the range's last month when the range ends earlier (design-direction §2.2), and the
 * month links keep every other filter.
 */
import type { ParamsInput } from "@/lib/analytics/filter-params";

export interface MonthRef {
  readonly year: number;
  /** 1–12. */
  readonly month: number;
}

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Every param as [key, value] pairs, from either shape. */
function pairs(params: ParamsInput): [string, string][] {
  if (params instanceof URLSearchParams) return [...params.entries()];
  return Object.entries(params).flatMap(([k, v]) => (v === undefined ? [] : (typeof v === "string" ? [v] : [...v]).map((x): [string, string] => [k, x])));
}

/** The month to show: a valid `?month=`, else the month of `rangeTo` when it is before today, else today's. */
export function monthFromParams(params: ParamsInput, today: string, rangeTo?: string | null): MonthRef {
  const m = MONTH.exec(pairs(params).find(([k]) => k === "month")?.[1] ?? "");
  // A year outside 1970–2100 is a typo or a probe, not a month with trades: fall back.
  if (m && Number(m[1]) >= 1970 && Number(m[1]) <= 2100) return { year: Number(m[1]), month: Number(m[2]) };
  const anchor = rangeTo && rangeTo < today ? rangeTo : today;
  return { year: Number(anchor.slice(0, 4)), month: Number(anchor.slice(5, 7)) };
}

export const monthKey = ({ year, month }: MonthRef) => `${year}-${String(month).padStart(2, "0")}`;

export function shiftMonth({ year, month }: MonthRef, by: number): MonthRef {
  const i = year * 12 + (month - 1) + by;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
}

/** `pathname?…&month=YYYY-MM`, every other param kept; null drops `month` (the current month). */
export function monthHref(pathname: string, params: ParamsInput, month: MonthRef | null): string {
  const q = new URLSearchParams();
  for (const [k, v] of pairs(params)) if (k !== "month") q.append(k, v);
  if (month) q.set("month", monthKey(month));
  const s = q.toString();
  return s ? `${pathname}?${s}` : pathname;
}

/** The calendar's three links: previous, next and this month. */
export function monthNav(pathname: string, params: ParamsInput, shown: MonthRef) {
  return { prev: monthHref(pathname, params, shiftMonth(shown, -1)), next: monthHref(pathname, params, shiftMonth(shown, 1)), current: monthHref(pathname, params, null) };
}
