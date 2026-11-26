/**
 * Sessions and execution windows on a user's clock (3R-ii-a: they are settings, not constants).
 *
 * A session is written on the settings' clock (`ClockSettings`):
 * - with no anchor zone, as plain times in the display zone;
 * - with an anchor zone, as the display zone's times in its *normal* relation to the anchor. An
 *   instant is placed by the anchor's wall time plus that normal gap, so in weeks when only one zone
 *   has changed its clocks the sessions move with the anchor.
 *
 * For Ikram's template (playbook.md §1): "All times are UK time, anchored to New York. They stay
 * the same in BST and GMT and run 1 hour earlier during DST mismatch weeks." The display zone is
 * Europe/London and the anchor America/New_York, with a normal gap of 5 hours.
 */

import type { ClockSettings, ExecutionWindowSetting, SessionSetting } from "../settings/types";
import { offsetMinutes, wallTime, zonedWallTimeToUtc } from "./zones";

const DAY = 24 * 60;
const mod = (m: number) => ((m % DAY) + DAY) % DAY;

/**
 * The display zone's normal offset from the anchor, in minutes: the gap in mid-January of the
 * given year. For UK and New York, both on standard time then, it is 5 hours.
 */
export function normalGapMinutes(clock: ClockSettings, year: number): number {
  if (!clock.anchorZone) return 0;
  const mid = new Date(Date.UTC(year, 0, 15, 12));
  return offsetMinutes(mid, clock.timeZone) - offsetMinutes(mid, clock.anchorZone);
}

/**
 * Whether a zone keeps summer time in January (a southern-hemisphere zone): its offset is higher in
 * January than in July. Anchoring needs mid-January to be the normal season for both zones (Q114).
 */
export function hasJanuarySummerTime(zone: string, year = 2026): boolean {
  return offsetMinutes(new Date(Date.UTC(year, 0, 15, 12)), zone) > offsetMinutes(new Date(Date.UTC(year, 6, 15, 12)), zone);
}

/**
 * The instant's position on the settings' clock, minutes from midnight. With an anchor, in a week
 * when the two zones' gap is not the normal one this differs from the display zone's own clock.
 */
export function clockMinutes(instant: Date, clock: ClockSettings): number {
  if (!clock.anchorZone) {
    const w = wallTime(instant, clock.timeZone);
    return w.hour * 60 + w.minute;
  }
  const a = wallTime(instant, clock.anchorZone);
  return mod(a.hour * 60 + a.minute + normalGapMinutes(clock, a.year));
}

/** True in a week when the display and anchor zones' gap is not the normal one (never without an anchor). */
export function isClockShifted(instant: Date, clock: ClockSettings): boolean {
  if (!clock.anchorZone) return false;
  const gap = offsetMinutes(instant, clock.timeZone) - offsetMinutes(instant, clock.anchorZone);
  return gap !== normalGapMinutes(clock, wallTime(instant, clock.timeZone).year);
}

const inRange = (m: number, start: number, end: number) => (start <= end ? m >= start && m < end : m >= start || m < end);

/** The session the instant falls in, or null outside all sessions. */
export function sessionAt(instant: Date, s: ClockSettings & { readonly sessions: readonly SessionSetting[] }): SessionSetting | null {
  const m = clockMinutes(instant, s);
  return s.sessions.find((x) => inRange(m, x.start, x.end)) ?? null;
}

/** The execution window the instant falls in, or null outside every window. */
export function executionWindowAt(
  instant: Date,
  s: ClockSettings & { readonly executionWindows: readonly ExecutionWindowSetting[] },
): ExecutionWindowSetting | null {
  const m = clockMinutes(instant, s);
  return s.executionWindows.find((w) => inRange(m, w.start, w.end)) ?? null;
}

export interface ScheduledBlock {
  readonly id: string;
  readonly label: string;
  readonly start: Date;
  readonly end: Date;
}

/** The real instant of a clock time on a date ("YYYY-MM-DD", the display zone's date). */
function instantOn(date: string, minutes: number, clock: ClockSettings): Date {
  const [y, mo, d] = date.split("-").map(Number) as [number, number, number];
  let at = minutes;
  let zone = clock.timeZone;
  if (clock.anchorZone) {
    at = minutes - normalGapMinutes(clock, y);
    zone = clock.anchorZone;
  }
  const dayShift = Math.floor(at / DAY);
  at = mod(at);
  const base = new Date(Date.UTC(y, mo - 1, d + dayShift));
  return zonedWallTimeToUtc(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), Math.floor(at / 60), at % 60, zone);
}

/** A block's real start and end on a date; one that crosses midnight ends the next day. */
function blockOn(date: string, start: number, end: number, clock: ClockSettings): { start: Date; end: Date } {
  return { start: instantOn(date, start, clock), end: instantOn(date, end <= start ? end + DAY : end, clock) };
}

/** Each session's real start and end on a date ("YYYY-MM-DD" in the display zone). */
export function sessionScheduleForDate(date: string, s: ClockSettings & { readonly sessions: readonly SessionSetting[] }): ScheduledBlock[] {
  return s.sessions.map((x) => ({ id: x.id, label: x.label, ...blockOn(date, x.start, x.end, s) }));
}

/** Each execution window's real start and end on a date ("YYYY-MM-DD" in the display zone). */
export function executionWindowScheduleForDate(
  date: string,
  s: ClockSettings & { readonly executionWindows: readonly ExecutionWindowSetting[] },
): ScheduledBlock[] {
  return s.executionWindows.map((w) => ({ id: w.id, label: w.label, ...blockOn(date, w.start, w.end, s) }));
}
