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

/** "YYYY-MM-DD" of `instant` in `timeZone`: the trading day key in the user's zone. */
export function dateKeyIn(instant: Date, timeZone: string): string {
  const w = wallTime(instant, timeZone);
  return `${w.year}-${pad2(w.month)}-${pad2(w.day)}`;
}

/** "YYYY-MM-DDTHH:MM:SS" of `instant` in `timeZone` (zone offsets are whole minutes, so the seconds carry over). */
export function toWallTime(instant: Date, timeZone: string): string {
  const w = wallTime(instant, timeZone);
  return `${w.year}-${pad2(w.month)}-${pad2(w.day)}T${pad2(w.hour)}:${pad2(w.minute)}:${pad2(instant.getUTCSeconds())}`;
}

/** "HH:MM" of `instant` in `timeZone`. */
export function clockIn(instant: Date, timeZone: string): string {
  const w = wallTime(instant, timeZone);
  return `${pad2(w.hour)}:${pad2(w.minute)}`;
}

export type ParsedWallTime =
  /** `ambiguous`: a DST fall-back repeated this time; `at` is its later occurrence. */
  | { readonly ok: true; readonly at: Date; readonly ambiguous: boolean }
  /** The clock never read this time in the zone: a DST jump skipped it, so the time is bad data. */
  | { readonly ok: false; readonly reason: "skipped" | "malformed" };

const WALL = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?$/;

/**
 * Read a wall time "YYYY-MM-DDTHH:MM[:SS[.fff]]" (a space in place of the T is accepted) in `timeZone`.
 * A time inside a skipped DST hour is refused, never moved to the jump (Phase 4 spec, 23 Nov note:
 * two closes in that hour would otherwise map to one instant and de-dupe to one). A repeated hour
 * takes its later occurrence, as `zonedWallTimeToUtc` does, and is marked `ambiguous`.
 */
export function parseWallTime(text: string, timeZone: string): ParsedWallTime {
  const m = WALL.exec(text.trim());
  if (!m) return { ok: false, reason: "malformed" };
  const [year, month, day, hour, minute, second] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? "0"].map(Number) as [number, number, number, number, number, number];
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return { ok: false, reason: "malformed" };
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCMonth() !== month - 1) return { ok: false, reason: "malformed" };
  const at = zonedWallTimeToUtc(year, month, day, hour, minute, timeZone);
  const back = wallTime(at, timeZone);
  if (back.year !== year || back.month !== month || back.day !== day || back.hour !== hour || back.minute !== minute) return { ok: false, reason: "skipped" };
  const ms = m[7] ? Math.round(Number(`0.${m[7]}`) * 1000) : 0;
  // The same wall minute an hour (or the zone's DST step) earlier means the clock read it twice.
  const earlier = [30, 60, 120].some((step) => {
    const w = wallTime(new Date(at.getTime() - step * 60_000), timeZone);
    return w.year === year && w.month === month && w.day === day && w.hour === hour && w.minute === minute;
  });
  return { ok: true, at: new Date(at.getTime() + second * 1000 + ms), ambiguous: earlier };
}
