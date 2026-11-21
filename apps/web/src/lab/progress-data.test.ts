import { describe, expect, it } from "vitest";
import { tradeWithinMaxLoss } from "@chartemis/core";
import { FIXTURE_PROGRESS_TODAY, FIXTURE_TRADES } from "./fixtures";
import { PROGRESS_DAYS, progressScoreHeatMap, progressSummary, ruleSummaries, today } from "./progress-data";

describe("Progress Tracker (fixture month; Ikram, 21 Nov 2026)", () => {
  it("today matches fixtures.md: 3 met, journal missed at 07:12, max loss per day open", () => {
    const t = today();
    expect(t.checks.map((c) => c.outcome)).toEqual(["missed", "met", "met", "met", "open"]);
    expect(t.checks.map((c) => c.outcome === "met" ? "met" : c.outcome)).toEqual(FIXTURE_PROGRESS_TODAY.map((r) => r.state));
    expect(t.checks[0]!.value).toBe("07:12");
    expect([t.score.met, t.score.decided, t.score.open]).toEqual([3, 4, 1]);
  });

  it("scores Mon–Fri 2–19 Nov; no-trade days (4 and 10 Nov) have nothing decided", () => {
    expect(PROGRESS_DAYS).toHaveLength(14);
    for (const dom of [4, 10]) expect(PROGRESS_DAYS.find((d) => d.dayOfMonth === dom)!.score.perfect).toBeNull();
  });

  it("past journal times are not recorded, so the rule is decided once (today)", () => {
    const journal = ruleSummaries().find((r) => r.rule.id === "journal-by")!;
    expect([journal.met, journal.decided]).toEqual([0, 1]);
  });

  it("every fixture full stop is within max loss per trade (planned risk + costs)", () => {
    for (const t of FIXTURE_TRADES) expect(tradeWithinMaxLoss({ net: t.net, risk: t.risk, commission: t.commission, swap: 0 }), t.day).toBe(true);
  });

  it("11 perfect days before today; today breaks the streak", () => {
    const s = progressSummary();
    expect(s.perfectDays).toBe(11);
    expect(s.streak).toEqual({ current: 0, best: 11 });
    expect([s.met, s.decided]).toEqual([47, 48]);
  });

  it("the heat map leaves weekends and no-trade days unscored", () => {
    const cells = progressScoreHeatMap();
    expect(cells.find((c) => c.date === "2026-11-04")!.value).toBeNull();
    expect(cells.find((c) => c.date === "2026-11-18")!.value).toBe(1);
    expect(cells.find((c) => c.date === "2026-11-19")!.value).toBe(0.75);
  });
});
