import { describe, expect, it } from "vitest";
import { dailyDrawdowns, dayStats, maxDrawdown, performanceSeries, reportStats, tagReport } from "./reports-data";
import { LAB_REPORTS, labTagReport } from "./reports-figures";

/** Phase 5C: the shared builder on the fixture month gives the approved figures (fixtures.md Derived line). */
describe("reportsFigures on the fixture month", () => {
  const s = LAB_REPORTS.stats;
  const old = reportStats();

  it("reproduces the Derived line", () => {
    expect(s.net.r).toBeCloseTo(10.57, 2);
    expect([s.wins, s.breakevens, s.losses]).toEqual([5, 3, 4]);
    expect(s.profitFactor).toBeCloseTo(3.54, 2); // Q7: breakevens left out
    expect(s.expectancyR).toBeCloseTo(0.88, 2);
  });

  it("matches every Overview figure the lab approved, the drawdown aside", () => {
    expect(s.net.usd).toBeCloseTo(old.net.usd, 6);
    expect(s.avgWin!.r).toBeCloseTo(old.avgWin.r, 9);
    expect(s.avgLoss!.r).toBeCloseTo(old.avgLoss.r, 9);
    expect(s.avgHold).toEqual(old.avgHold);
    expect([s.maxConsecutiveWins, s.maxConsecutiveLosses, s.longs, s.shorts]).toEqual([old.maxConsecutiveWins, old.maxConsecutiveLosses, old.longs, old.shorts]);
    expect(s.avgPlannedR).toBeCloseTo(old.avgPlannedR!, 9);
    const d = dayStats();
    expect(LAB_REPORTS.days.tradingDays).toBe(d.tradingDays);
    expect(LAB_REPORTS.days.loggedDays).toBe(d.loggedDays);
    expect(LAB_REPORTS.days.bestDay!.label).toBe(d.bestDay.day);
    expect(LAB_REPORTS.days.worstDay!.net.r).toBeCloseTo(d.worstDay.net.r, 9);
  });

  it("weeks and months follow the approved series", () => {
    expect(LAB_REPORTS.series.week.map((p) => p.net.r!.toFixed(2))).toEqual(performanceSeries("week").map((p) => p.net.r.toFixed(2)));
    expect(LAB_REPORTS.series.month.map((p) => p.label)).toEqual(["Nov 2026"]);
    expect(LAB_REPORTS.headline!.best.net.r).toBeCloseTo(10.57, 2);
  });

  it("takes the realised drawdown fill by fill, as the Dashboard (Checkpoint A shows the change)", () => {
    const dd = LAB_REPORTS.drawdown!;
    expect(dd.maxPct).toBeCloseTo(-1.14, 2);
    expect(dd.max.usd).toBeCloseTo(-1182.725, 3);
    // Each fill carries its share of R (money ÷ risk), so the depth agrees with the money fall.
    expect(dd.max.r).toBeCloseTo(-1.18, 2);
    expect([dd.from, dd.trough, dd.episodes]).toEqual(["5 Nov", "12 Nov", 5]);
    expect(dd.averagePct).toBeCloseTo(-0.862, 3);
    expect(dd.recoveryFactor).toBeCloseTo(8.92, 2);
    // Close-only (the approved lab figure before 5C), for the comparison at Checkpoint A.
    expect(maxDrawdown().maxPct).toBeCloseTo(-1.11, 2);
  });

  it("keeps the daily drawdown (already fill by fill)", () => {
    const old = dailyDrawdowns();
    expect(LAB_REPORTS.dailyDrawdown!.days).toBe(old.days.length);
    expect(LAB_REPORTS.dailyDrawdown!.averagePct).toBeCloseTo(old.averagePct, 9);
    expect(LAB_REPORTS.dailyDrawdown!.worst.pct).toBeCloseTo(old.max.pct, 9);
  });
});

describe("tagReportFigures on the fixture month", () => {
  it("ranks mistakes by cost against the +0.94R clean average over 6", () => {
    const r = labTagReport("mistakes")!;
    const old = tagReport("mistakes")!;
    expect(r.cleanTrades).toBe(6);
    expect(r.cleanAvgR).toBeCloseTo(0.94, 2);
    expect(r.rows.map((x) => [x.value, x.costR?.toFixed(4)])).toEqual(old.rows.map((x) => [x.value, x.costR?.toFixed(4)]));
  });

  it("names models in the Model report and keeps every category's rows", () => {
    expect(labTagReport("model")!.rows.map((r) => r.label).sort()).toEqual(["SLQ", "SMC 2.0", "Traditional SMC"]);
    expect(labTagReport("setups")!.rows.map((r) => r.value)).toEqual(tagReport("setups")!.rows.map((r) => r.value));
    expect(labTagReport("nope")).toBeUndefined();
  });
});
