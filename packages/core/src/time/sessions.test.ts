import { describe, expect, it } from "vitest";
import {
  executionWindowAt,
  executionWindowScheduleForUkDate,
  isDstMismatch,
  sessionAt,
  sessionScheduleForUkDate,
} from "./sessions";
import { formatUkTime, zonedWallTimeToUtc, TZ_UK } from "./zones";

/** Build an instant from a UK wall-clock time. */
const uk = (y: number, mo: number, d: number, h: number, mi: number) => zonedWallTimeToUtc(y, mo, d, h, mi, TZ_UK);

describe("sessions — normal weeks (playbook §1)", () => {
  it("winter (GMT): 08:30 UK is London, window 8 - 9am", () => {
    const t = uk(2026, 11, 10, 8, 30);
    expect(isDstMismatch(t)).toBe(false);
    expect(sessionAt(t)?.id).toBe("london");
    expect(executionWindowAt(t)?.tag).toBe("8 - 9am");
  });

  it("summer (BST): 07:30 UK is London, window 7 - 8am", () => {
    const t = uk(2026, 7, 15, 7, 30);
    expect(isDstMismatch(t)).toBe(false);
    expect(sessionAt(t)?.id).toBe("london");
    expect(executionWindowAt(t)?.tag).toBe("7 - 8am");
  });

  it("02:00 UK is Asia, 06:00 is Frankfurt, neither allows entries", () => {
    expect(sessionAt(uk(2026, 11, 10, 2, 0))?.id).toBe("asia");
    expect(sessionAt(uk(2026, 11, 10, 6, 0))?.id).toBe("frankfurt");
    expect(sessionAt(uk(2026, 11, 10, 6, 0))?.entriesAllowed).toBe(false);
  });

  it("boundaries: 10:00 is Lull (no entries, no window); 12:00 is New York 12 - 1pm", () => {
    const lull = uk(2026, 11, 10, 10, 0);
    expect(sessionAt(lull)?.id).toBe("lull");
    expect(sessionAt(lull)?.entriesAllowed).toBe(false);
    expect(executionWindowAt(lull)).toBeNull();
    const ny = uk(2026, 11, 10, 12, 0);
    expect(sessionAt(ny)?.id).toBe("newYork");
    expect(executionWindowAt(ny)?.tag).toBe("12 - 1pm");
  });

  it("15:59 is 3 - 4pm; 16:00 and 17:00 are outside all sessions", () => {
    expect(executionWindowAt(uk(2026, 11, 10, 15, 59))?.tag).toBe("3 - 4pm");
    expect(sessionAt(uk(2026, 11, 10, 16, 0))).toBeNull();
    expect(sessionAt(uk(2026, 11, 10, 17, 0))).toBeNull();
  });
});

describe("sessions — DST mismatch weeks run 1 hour earlier (playbook §1)", () => {
  it("rubric example: a 06:15 UK entry in a mismatch week = 7 - 8am", () => {
    const t = uk(2027, 3, 15, 6, 15); // 14–27 Mar 2027 mismatch (playbook §1)
    expect(isDstMismatch(t)).toBe(true);
    expect(sessionAt(t)?.id).toBe("london");
    expect(executionWindowAt(t)?.tag).toBe("7 - 8am");
  });

  it("playbook's listed 2027 mismatch weeks are detected, and the days around them are not", () => {
    expect(isDstMismatch(uk(2027, 3, 13, 12, 0))).toBe(false);
    expect(isDstMismatch(uk(2027, 3, 14, 12, 0))).toBe(true);
    expect(isDstMismatch(uk(2027, 3, 27, 12, 0))).toBe(true);
    expect(isDstMismatch(uk(2027, 3, 29, 12, 0))).toBe(false);
    expect(isDstMismatch(uk(2027, 10, 30, 12, 0))).toBe(false);
    expect(isDstMismatch(uk(2027, 10, 31, 12, 0))).toBe(true);
    expect(isDstMismatch(uk(2027, 11, 6, 12, 0))).toBe(true);
    expect(isDstMismatch(uk(2027, 11, 8, 12, 0))).toBe(false);
  });

  it("autumn 2026 mismatch week (25–31 Oct): 06:30 UK is London 7 - 8am", () => {
    const t = uk(2026, 10, 27, 6, 30);
    expect(isDstMismatch(t)).toBe(true);
    expect(executionWindowAt(t)?.tag).toBe("7 - 8am");
  });
});

describe("session schedule for a UK date", () => {
  const times = (date: string) =>
    Object.fromEntries(sessionScheduleForUkDate(date).map((b) => [b.id, `${formatUkTime(b.start)}–${formatUkTime(b.end)}`]));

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
    const w = executionWindowScheduleForUkDate("2027-03-15");
    expect(formatUkTime(w[0]!.start)).toBe("06:00");
    expect(w[0]!.label).toBe("7 - 8am");
  });
});
