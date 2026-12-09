import { describe, expect, it } from "vitest";
import { tradeWithinMaxLoss } from "@chartemis/core";
import { FIXTURE_PROGRESS_TODAY, FIXTURE_TRADES } from "./fixtures";
import { PROGRESS_DAYS, progressScoreHeatMap, progressSummary, ruleSummaries, today } from "./progress-data";
import { maxDrawdown } from "./reports-data";

describe("Progress Tracker (fixture month; Ikram, 21 Nov 2026)", () => {
  it("today matches fixtures.md: journal met late (plan 07:12, first entry 08:42, Q72), max loss per day open", () => {
    const t = today();
    expect(t.checks.map((c) => c.outcome)).toEqual(["met", "met", "met", "met", "open"]);
    expect(t.checks[0]!.late).toBe(true);
    expect(t.checks.map((c) => c.outcome === "met" ? "met" : c.outcome)).toEqual(FIXTURE_PROGRESS_TODAY.map((r) => r.state));
    expect(t.checks[0]!.value).toBe("07:12 · late");
    expect([t.score.met, t.score.decided, t.score.open]).toEqual([4, 4, 1]);
  });

  it("scores Mon–Fri 2–19 Nov; no-trade days (4 and 10 Nov) have nothing decided", () => {
    expect(PROGRESS_DAYS).toHaveLength(14);
    for (const dom of [4, 10]) expect(PROGRESS_DAYS.find((d) => d.dayOfMonth === dom)!.score.perfect).toBeNull();
  });

  it("past journal times are not recorded, so the rule is decided once (today)", () => {
    const journal = ruleSummaries().find((r) => r.rule.id === "journal-by")!;
    expect([journal.met, journal.decided]).toEqual([1, 1]);
    expect(journal.average).toEqual({ kind: "text", text: "07:12 (1 day)" });
  });

  it("every fixture trade risks at most 1% and loses no more than planned risk + costs", () => {
    for (const t of FIXTURE_TRADES) {
      const riskPct = (t.risk / (t.balanceAfter - t.net)) * 100;
      expect(riskPct, t.day).toBeLessThanOrEqual(1);
      expect(tradeWithinMaxLoss({ net: t.net, risk: t.risk, commission: t.commission, swap: 0, riskPct, capPct: 1 }), t.day).toBe(true);
    }
  });

  it("the month never reaches the −5% drawdown that would cut the cap to 0.5%", () => {
    expect(maxDrawdown().maxPct).toBeGreaterThan(-5);
  });

  it("11 perfect days; today is unfinished (a rule open), so it neither extends nor breaks the streak (Q62)", () => {
    const s = progressSummary();
    expect(s.perfectDays).toBe(11);
    expect(today().score.perfect).toBeNull();
    // The discipline streak (audit P2-1): the 13 journaled weekdays 2–18 Nov; today is open.
    expect(s.streak).toEqual({ current: 13, best: 13, mark: 10 });
    expect([s.met, s.decided]).toEqual([48, 48]);
  });

  it("the heat map leaves weekends and no-trade days unscored", () => {
    const cells = progressScoreHeatMap();
    expect(cells.find((c) => c.date === "2026-11-04")!.value).toBeNull();
    expect(cells.find((c) => c.date === "2026-11-18")!.value).toBe(1);
    expect(cells.find((c) => c.date === "2026-11-19")!.value).toBe(1);
  });
});
