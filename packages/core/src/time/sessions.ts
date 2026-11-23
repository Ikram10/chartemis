/**
 * Sessions and execution windows.
 *
 * playbook.md §1: "All times are UK time, anchored to New York. They stay the same in BST and GMT
 * and run 1 hour earlier during DST mismatch weeks. Tag execution windows by their normal-period label."
 *
 * Implementation: every session is defined by its NORMAL-PERIOD UK label. Normal period = UK is
 * New York + 5h, so each label maps to a fixed New York wall time (label − 5h). We classify an
 * instant by its New York wall time, which makes DST-mismatch weeks shift automatically.
 */

import { TZ_NY, TZ_UK, offsetMinutes, wallTime, zonedWallTimeToUtc } from "./zones";

/** Normal-period offset between UK and New York wall clocks. */
export const UK_MINUS_NY_NORMAL_MINUTES = 5 * 60;

export type SessionId = "asia" | "frankfurt" | "london" | "lull" | "newYork";

export interface SessionDef {
  readonly id: SessionId;
  readonly label: string;
  /** Normal-period UK label times, minutes from midnight. End is exclusive. */
  readonly startUk: number;
  readonly endUk: number;
  readonly entriesAllowed: boolean;
  readonly src: string;
}

const hm = (h: number, m = 0) => h * 60 + m;

export const SESSIONS: readonly SessionDef[] = [
  { id: "asia", label: "Asia", startUk: hm(1), endUk: hm(5), entriesAllowed: false, src: "playbook.md §1" },
  { id: "frankfurt", label: "Frankfurt", startUk: hm(5), endUk: hm(7), entriesAllowed: false, src: "playbook.md §3 Liquidity & Sessions" },
  { id: "london", label: "London", startUk: hm(7), endUk: hm(10), entriesAllowed: true, src: "playbook.md §1" },
  { id: "lull", label: "London Lull", startUk: hm(10), endUk: hm(12), entriesAllowed: false, src: "playbook.md §1 (no entries)" },
  { id: "newYork", label: "New York", startUk: hm(12), endUk: hm(16), entriesAllowed: true, src: "playbook.md §1" },
];

/** The seven Execution Window tags (audit_rubric.md §4 Execution Window). */
export type ExecutionWindowTag = "7 - 8am" | "8 - 9am" | "9 - 10am" | "12 - 1pm" | "1 - 2pm" | "2 - 3pm" | "3 - 4pm";

export interface ExecutionWindowDef {
  readonly tag: ExecutionWindowTag;
  readonly session: "london" | "newYork";
  readonly startUk: number;
  readonly endUk: number;
}

export const EXECUTION_WINDOWS: readonly ExecutionWindowDef[] = [
  { tag: "7 - 8am", session: "london", startUk: hm(7), endUk: hm(8) },
  { tag: "8 - 9am", session: "london", startUk: hm(8), endUk: hm(9) },
  { tag: "9 - 10am", session: "london", startUk: hm(9), endUk: hm(10) },
  { tag: "12 - 1pm", session: "newYork", startUk: hm(12), endUk: hm(13) },
  { tag: "1 - 2pm", session: "newYork", startUk: hm(13), endUk: hm(14) },
  { tag: "2 - 3pm", session: "newYork", startUk: hm(14), endUk: hm(15) },
  { tag: "3 - 4pm", session: "newYork", startUk: hm(15), endUk: hm(16) },
];

/**
 * The instant's position on the NORMAL-PERIOD UK clock (minutes from midnight), derived from
 * New York time. In normal weeks this equals the real UK time; in mismatch weeks it is
 * 1 hour later than the real UK clock (so a 06:15 UK entry reads 07:15 → "7 - 8am").
 */
export function normalUkMinutes(instant: Date): number {
  const ny = wallTime(instant, TZ_NY);
  return (ny.hour * 60 + ny.minute + UK_MINUS_NY_NORMAL_MINUTES) % (24 * 60);
}

/** True when the UK/New York gap is not the normal 5 hours (DST mismatch weeks). */
export function isDstMismatch(instant: Date): boolean {
  return offsetMinutes(instant, TZ_UK) - offsetMinutes(instant, TZ_NY) !== UK_MINUS_NY_NORMAL_MINUTES;
}

const inRange = (m: number, start: number, end: number) => m >= start && m < end;

/** The session the instant falls in, or null outside all sessions. */
export function sessionAt(instant: Date): SessionDef | null {
  const m = normalUkMinutes(instant);
  return SESSIONS.find((s) => inRange(m, s.startUk, s.endUk)) ?? null;
}

/** The execution-window tag for the instant, or null when outside every window. */
export function executionWindowAt(instant: Date): ExecutionWindowDef | null {
  const m = normalUkMinutes(instant);
  return EXECUTION_WINDOWS.find((w) => inRange(m, w.startUk, w.endUk)) ?? null;
}

export interface ScheduledBlock {
  readonly id: string;
  readonly label: string;
  readonly start: Date;
  readonly end: Date;
}

/**
 * Real instants for a session/window on a given UK trading date ("YYYY-MM-DD").
 * Maps the normal-period UK label to New York wall time (label − 5h) and converts to UTC.
 */
function blockOnUkDate(ukDate: string, startUk: number, endUk: number): { start: Date; end: Date } {
  const [y, mo, d] = ukDate.split("-").map(Number) as [number, number, number];
  const toInstant = (ukMin: number) => {
    let nyMin = ukMin - UK_MINUS_NY_NORMAL_MINUTES;
    let dayShift = 0;
    if (nyMin < 0) {
      nyMin += 24 * 60;
      dayShift = -1;
    }
    const base = new Date(Date.UTC(y, mo - 1, d + dayShift));
    return zonedWallTimeToUtc(
      base.getUTCFullYear(),
      base.getUTCMonth() + 1,
      base.getUTCDate(),
      Math.floor(nyMin / 60),
      nyMin % 60,
      TZ_NY,
    );
  };
  return { start: toInstant(startUk), end: toInstant(endUk) };
}

export function sessionScheduleForUkDate(ukDate: string): ScheduledBlock[] {
  return SESSIONS.map((s) => ({ id: s.id, label: s.label, ...blockOnUkDate(ukDate, s.startUk, s.endUk) }));
}

export function executionWindowScheduleForUkDate(ukDate: string): ScheduledBlock[] {
  return EXECUTION_WINDOWS.map((w) => ({ id: w.tag, label: w.tag, ...blockOnUkDate(ukDate, w.startUk, w.endUk) }));
}
