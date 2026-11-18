import { describe, expect, it } from "vitest";
import { roundTo } from "@/lib/format";
import { FIXTURE_SUMMARY, FIXTURE_TRADES } from "./fixtures";
import { byModel, dayStats, maxDrawdown, monthHeadline, performanceSeries, reportStats, tagReport, TAG_CATEGORIES } from "./reports-data";

const r = (day: string) => FIXTURE_TRADES.find((t) => t.day === day)!.r;
const r2 = (x: number) => roundTo(x, 2);

describe("Reports data: month figures match fixtures.md (Derived line)", () => {
  const s = reportStats();

  it("net, W / BE / L, win rate, profit factor", () => {
    expect(r2(s.net.r)).toBe(FIXTURE_SUMMARY.netR);
    expect(r2(s.net.usd)).toBe(FIXTURE_SUMMARY.netUsd);
    expect([s.wins, s.breakevens, s.losses]).toEqual([FIXTURE_SUMMARY.wins, FIXTURE_SUMMARY.breakevens, FIXTURE_SUMMARY.losses]);
    expect(Math.round(s.winRatePct)).toBe(FIXTURE_SUMMARY.winRatePct);
    expect(r2(s.profitFactor!)).toBe(FIXTURE_SUMMARY.profitFactor);
  });

  it("average R, average win, average loss", () => {
    expect(r2(s.avgTrade.r)).toBe(FIXTURE_SUMMARY.avgR);
    expect(r2(s.avgRealizedR)).toBe(FIXTURE_SUMMARY.avgR);
    expect(r2(s.avgWin.r)).toBe(FIXTURE_SUMMARY.avgWinR);
    expect(r2(s.avgLoss.r)).toBe(FIXTURE_SUMMARY.avgLossR);
  });

  it("expectancy = (win rate × avg win) − (loss rate × avg loss)", () => {
    const wins = FIXTURE_TRADES.filter((t) => t.r > 0.1).map((t) => t.r);
    const losses = FIXTURE_TRADES.filter((t) => t.r < -0.1).map((t) => t.r);
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const expected = (wins.length / 12) * avg(wins) - (losses.length / 12) * Math.abs(avg(losses));
    expect(s.expectancyR).toBeCloseTo(expected, 12);
  });

  it("deepest drawdown −1.15R, from +3.82R after 5 Nov to +2.67R after 11 Nov", () => {
    const dd = maxDrawdown();
    expect(r2(dd.max.r)).toBe(FIXTURE_SUMMARY.deepestDrawdownR);
    expect([dd.from, dd.to]).toEqual(["5 Nov", "11 Nov"]);
    // feature-parity: drop ÷ peak cumulative before the drop × 100.
    const peak = r("2 Nov") + r("3 Nov") + r("5 Nov");
    expect(dd.maxPct).toBeCloseTo((dd.max.r / peak) * 100, 9);
  });

  it("by model: Traditional SMC +12.01R (4), SLQ −0.32R (6), SMC 2.0 −1.13R (2)", () => {
    const m = Object.fromEntries(byModel().map((x) => [x.model, [r2(x.net.r), x.trades]]));
    expect(m).toEqual({ SLQ: [-0.32, 6], "Traditional SMC": [12.01, 4], "SMC 2.0": [-1.13, 2] });
  });

  it("largest win 12 Nov, largest loss 3 Nov or 18 Nov (−1.06R), long/short split", () => {
    expect(s.largestWin!.day).toBe("12 Nov");
    expect(r2(s.largestLoss!.r)).toBe(-1.06);
    expect(s.longs + s.shorts).toBe(12);
  });

  it("days: 12 trading days, 5 / 4 / 3, logged days 13 (11 trading days before today plus 4 and 10 Nov)", () => {
    const d = dayStats();
    expect([d.tradingDays, d.winningDays, d.losingDays, d.breakevenDays]).toEqual([12, 5, 4, 3]);
    // 11 trading days before today (19 Nov is unfinished) plus the journaled no-trade days 4 and 10 Nov.
    expect(d.loggedDays).toBe(11 + 2);
    expect(d.bestDay.day).toBe("12 Nov");
  });

  it("performance series: cumulative ends on the month net in every grouping; weeks match fixtures.md", () => {
    for (const g of ["day", "week", "month"] as const) {
      expect(r2(performanceSeries(g).at(-1)!.cumulative.r)).toBe(FIXTURE_SUMMARY.netR);
    }
    expect(performanceSeries("week").map((p) => r2(p.net.r))).toEqual([3.76, 3.03, 3.78]);
    expect(monthHeadline().months).toBe(1);
  });
});

describe("Reports data: tag reports", () => {
  it("every taxonomy category has a page", () => {
    for (const c of TAG_CATEGORIES) expect(tagReport(c.id)).toBeDefined();
    expect(tagReport("nope")).toBeUndefined();
  });

  it("each tag row counts the trades that carry it; cross-analysis cells add up to the row", () => {
    for (const { id } of TAG_CATEGORIES) {
      const rep = tagReport(id)!;
      for (const row of rep.rows) {
        const cells = rep.pairs.map((p) => rep.cross[row.value]![p]!);
        expect(cells.reduce((a, c) => a + c.trades, 0)).toBe(row.trades);
        expect(cells.reduce((a, c) => a + c.net.r, 0)).toBeCloseTo(row.net.r, 9);
      }
    }
  });

  it("Setups: slq london sweep asia on 2, 9 and 19 Nov", () => {
    const row = tagReport("setups")!.rows.find((x) => x.value === "slq london sweep asia")!;
    expect(row.trades).toBe(3);
    expect(row.net.r).toBeCloseTo(r("2 Nov") + r("9 Nov") + r("19 Nov"), 9);
  });

  it("Mistakes: cost = (avg R with the mistake − avg R of trades with no mistake) × trades (Ikram, 18 Nov)", () => {
    const rep = tagReport("mistakes")!;
    // Reviewed trades with no mistake: 19 Nov is unreviewed, so it is not in the baseline.
    const clean = ["5 Nov", "6 Nov", "9 Nov", "13 Nov", "17 Nov", "18 Nov"].map(r);
    const cleanAvg = clean.reduce((a, b) => a + b, 0) / clean.length;
    expect(rep.cleanTrades).toBe(6);
    expect(rep.cleanAvgR).toBeCloseTo(cleanAvg, 12);
    const cost = (v: string) => rep.rows.find((x) => x.value === v)!.costR!;
    expect(cost("market chased")).toBeCloseTo(r("3 Nov") - cleanAvg, 12);
    expect(cost("entry can be refined")).toBeCloseTo(r("12 Nov") - cleanAvg, 12);
    // Ranked by cost, costliest first.
    const costs = rep.rows.map((x) => x.costR!);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
  });

  it("ties are counted, not broken silently (Mistakes: five tags with one trade each)", () => {
    expect(tagReport("mistakes")!.headline!.ties.mostActive).toBe(5);
  });

  it("average planned R leaves out trades with no stop and breakeven holds are averaged", () => {
    const s = reportStats();
    expect(s.plannedRTrades).toBe(12);
    expect(s.avgHold.breakevens).not.toBeNull();
  });

  it("headline cards: best and least by net R, most active by count", () => {
    const rep = tagReport("setups")!;
    const nets = rep.rows.map((x) => x.net.r);
    expect(rep.headline!.best.net.r).toBe(Math.max(...nets));
    expect(rep.headline!.least.net.r).toBe(Math.min(...nets));
    expect(rep.headline!.mostActive.trades).toBe(Math.max(...rep.rows.map((x) => x.trades)));
  });
});
