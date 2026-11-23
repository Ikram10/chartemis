/**
 * Time-zone helpers built on Intl only (no dependencies).
 * All instants are JS Dates (UTC internally). Wall-clock parts are for a named IANA zone.
 */

export const TZ_UK = "Europe/London";
export const TZ_NY = "America/New_York";

export interface WallTime {
  year: number;
  month: number; // 1–12
  day: number;
  hour: number; // 0–23
  minute: number;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
    });
    formatterCache.set(timeZone, f);
  }
  return f;
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Wall-clock time of `instant` in `timeZone`. */
export function wallTime(instant: Date, timeZone: string): WallTime {
  const parts = formatter(timeZone).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    weekday: WEEKDAYS[get("weekday")] ?? 0,
  };
}

/** UTC offset of `timeZone` at `instant`, in minutes (e.g. BST = +60, EDT = −240). */
export function offsetMinutes(instant: Date, timeZone: string): number {
  const w = wallTime(instant, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
  const truncated = Math.floor(instant.getTime() / 60_000) * 60_000;
  return Math.round((asUtc - truncated) / 60_000);
}

/**
 * The instant at which the wall clock in `timeZone` reads the given date and time.
 * A time repeated by a DST change returns its later occurrence. A time skipped by a DST jump
 * returns the instant of the jump.
 */
export function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const DAY = 86_400_000;
  const before = offsetMinutes(new Date(wall - DAY), timeZone);
  const after = offsetMinutes(new Date(wall + DAY), timeZone);
  const matches = [wall - before * 60_000, wall - after * 60_000].filter((t) => t + offsetMinutes(new Date(t), timeZone) * 60_000 === wall);
  if (matches.length) return new Date(Math.max(...matches));

  // Skipped: find the minute the offset changed.
  let lo = Math.floor((wall - DAY) / 60_000);
  let hi = Math.ceil((wall + DAY) / 60_000);
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (offsetMinutes(new Date(mid * 60_000), timeZone) === before) lo = mid;
    else hi = mid;
  }
  return new Date(hi * 60_000);
}

export const pad2 = (n: number) => String(n).padStart(2, "0");

/** "HH:MM" in UK time. */
export function formatUkTime(instant: Date): string {
  const w = wallTime(instant, TZ_UK);
  return `${pad2(w.hour)}:${pad2(w.minute)}`;
}

/** "YYYY-MM-DD" in UK time. */
export function ukDateKey(instant: Date): string {
  const w = wallTime(instant, TZ_UK);
  return `${w.year}-${pad2(w.month)}-${pad2(w.day)}`;
}
