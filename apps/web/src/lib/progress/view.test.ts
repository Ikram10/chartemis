import { describe, expect, it } from "vitest";
import { heatMapFrom, scoreTrend, type ProgressDay } from "./view";

describe("heatMapFrom (audit P2-9)", () => {
  it("starts on the Monday of your first journal week", () => {
    // Wed 2 Dec 2026 → Mon 30 Nov.
    expect(heatMapFrom("2026-09-14", "2026-12-02", "2026-12-10")).toBe("2026-11-30");
  });
  it("starts this week before any journal entry", () => {
    expect(heatMapFrom("2026-09-14", null, "2026-12-10")).toBe("2026-12-07");
  });
  it("never starts before the period read", () => {
    expect(heatMapFrom("2026-09-14", "2026-03-02", "2026-12-10")).toBe("2026-09-14");
  });
  it("a Sunday start goes back to its Monday", () => {
    expect(heatMapFrom("2026-09-14", "2026-12-06", "2026-12-10")).toBe("2026-11-30");
  });
});

describe("scoreTrend (UI upgrade PR 4)", () => {
  const day = (date: string, score: number | null, isToday = false): ProgressDay =>
    ({ date, label: date, checks: [], isToday, weekday: true, journaled: true, traded: true, score: { met: 0, missed: 0, open: 0, decided: score === null ? 0 : 1, score, perfect: null } }) as unknown as ProgressDay;
  const today = day("2026-12-10", 0.5, true);
  it("averages the decided days of the last 30, oldest first, without today", () => {
    const t = scoreTrend([day("2026-12-09", 1), day("2026-12-01", 0.5), today, day("2026-12-08", null)], today);
    expect(t.points.map((p) => p.date)).toEqual(["2026-12-01", "2026-12-09"]);
    expect(t.average).toBe(0.75);
  });
  it("keeps the 30 days before today, no more", () => {
    const t = scoreTrend([day("2026-11-09", 0), day("2026-11-10", 1)], today);
    expect(t.points.map((p) => p.date)).toEqual(["2026-11-10"]);
  });
  it("has no average with nothing decided", () => {
    expect(scoreTrend([today], today).average).toBeNull();
  });
});
