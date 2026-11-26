import { describe, expect, it } from "vitest";
import { TRADING_TEMPLATE_LONDON_NY as T } from "../templates/trading";
import { executionWindowAt, executionWindowScheduleForDate, isClockShifted, sessionAt, sessionScheduleForDate } from "./sessions";
import { formatUkTime, zonedWallTimeToUtc, TZ_UK } from "./zones";

/** Build an instant from a UK wall-clock time. */
const uk = (y: number, mo: number, d: number, h: number, mi: number) => zonedWallTimeToUtc(y, mo, d, h, mi, TZ_UK);

describe("sessions — normal weeks (playbook §1)", () => {
  it("winter (GMT): 08:30 UK is London, window 8 - 9am", () => {
    const t = uk(2026, 11, 10, 8, 30);
    expect(isClockShifted(t, T)).toBe(false);
    expect(sessionAt(t, T)?.id).toBe("london");
    expect(executionWindowAt(t, T)?.label).toBe("8 - 9am");
  });

  it("summer (BST): 07:30 UK is London, window 7 - 8am", () => {
    const t = uk(2026, 7, 15, 7, 30);
    expect(isClockShifted(t, T)).toBe(false);
    expect(sessionAt(t, T)?.id).toBe("london");
    expect(executionWindowAt(t, T)?.label).toBe("7 - 8am");
  });

  it("02:00 UK is Asia, 06:00 is Frankfurt, neither allows entries", () => {
    expect(sessionAt(uk(2026, 11, 10, 2, 0), T)?.id).toBe("asia");
    expect(sessionAt(uk(2026, 11, 10, 6, 0), T)?.id).toBe("frankfurt");
    expect(sessionAt(uk(2026, 11, 10, 6, 0), T)?.entriesAllowed).toBe(false);
  });

  it("boundaries: 10:00 is Lull (no entries, no window); 12:00 is New York 12 - 1pm", () => {
    const lull = uk(2026, 11, 10, 10, 0);
    expect(sessionAt(lull, T)?.id).toBe("lull");
    expect(sessionAt(lull, T)?.entriesAllowed).toBe(false);
    expect(executionWindowAt(lull, T)).toBeNull();
    const ny = uk(2026, 11, 10, 12, 0);
    expect(sessionAt(ny, T)?.id).toBe("newYork");
    expect(executionWindowAt(ny, T)?.label).toBe("12 - 1pm");
  });

  it("15:59 is 3 - 4pm; 16:00 and 17:00 are outside all sessions", () => {
    expect(executionWindowAt(uk(2026, 11, 10, 15, 59), T)?.label).toBe("3 - 4pm");
    expect(sessionAt(uk(2026, 11, 10, 16, 0), T)).toBeNull();
    expect(sessionAt(uk(2026, 11, 10, 17, 0), T)).toBeNull();
  });
});

describe("sessions — DST mismatch weeks run 1 hour earlier (playbook §1)", () => {
  it("rubric example: a 06:15 UK entry in a mismatch week = 7 - 8am", () => {
    const t = uk(2027, 3, 15, 6, 15); // 14–27 Mar 2027 mismatch (playbook §1)
    expect(isClockShifted(t, T)).toBe(true);
    expect(sessionAt(t, T)?.id).toBe("london");
    expect(executionWindowAt(t, T)?.label).toBe("7 - 8am");
  });

  it("playbook's listed 2027 mismatch weeks are detected, and the days around them are not", () => {
    expect(isClockShifted(uk(2027, 3, 13, 12, 0), T)).toBe(false);
    expect(isClockShifted(uk(2027, 3, 14, 12, 0), T)).toBe(true);
    expect(isClockShifted(uk(2027, 3, 27, 12, 0), T)).toBe(true);
    expect(isClockShifted(uk(2027, 3, 29, 12, 0), T)).toBe(false);
    expect(isClockShifted(uk(2027, 10, 30, 12, 0), T)).toBe(false);
    expect(isClockShifted(uk(2027, 10, 31, 12, 0), T)).toBe(true);
    expect(isClockShifted(uk(2027, 11, 6, 12, 0), T)).toBe(true);
    expect(isClockShifted(uk(2027, 11, 8, 12, 0), T)).toBe(false);
  });

  it("autumn 2026 mismatch week (25–31 Oct): 06:30 UK is London 7 - 8am", () => {
    const t = uk(2026, 10, 27, 6, 30);
    expect(isClockShifted(t, T)).toBe(true);
    expect(executionWindowAt(t, T)?.label).toBe("7 - 8am");
  });
});

describe("session schedule for a UK date", () => {
  const times = (date: string) =>
    Object.fromEntries(sessionScheduleForDate(date, T).map((b) => [b.id, `${formatUkTime(b.start)}–${formatUkTime(b.end)}`]));

  it("normal day matches playbook §1 exactly", () => {
    expect(times("2026-11-10")).toEqual({
      asia: "01:00–05:00",
      frankfurt: "05:00–07:00",
      london: "07:00–10:00",
      lull: "10:00–12:00",
      newYork: "12:00–16:00",
    });
  });

  it("normal summer day is the same in BST", () => {
    expect(times("2026-07-15").london).toBe("07:00–10:00");
  });

  it("mismatch day runs 1 hour earlier", () => {
    expect(times("2027-03-15")).toEqual({
      asia: "00:00–04:00",
      frankfurt: "04:00–06:00",
      london: "06:00–09:00",
      lull: "09:00–11:00",
      newYork: "11:00–15:00",
    });
  });

  it("execution windows follow the same shift", () => {
    const w = executionWindowScheduleForDate("2027-03-15", T);
    expect(formatUkTime(w[0]!.start)).toBe("06:00");
    expect(w[0]!.label).toBe("7 - 8am");
  });
});
