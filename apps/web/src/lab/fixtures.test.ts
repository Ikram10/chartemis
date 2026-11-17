import { deriveSession, deriveWindow, isBreakeven, TZ_UK, zonedWallTimeToUtc } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { resultOf } from "@/components/result-badge";
import { cumulativeR, FIXTURE_SUMMARY, FIXTURE_TRADES, rByModel } from "./fixtures";
import { calendarDays, dailyR, dayResults, drawdownSeries, gradesFor, grossR, timePoints } from "./system-data";

/** The typed fixture month must reproduce the "Derived" line of docs/design/fixtures.md. */

const sum = (values: readonly number[]) => Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
const rOf = (filter: (t: (typeof FIXTURE_TRADES)[number]) => boolean) => sum(FIXTURE_TRADES.filter(filter).map((t) => t.r));

describe("fixture month totals (fixtures.md)", () => {
  it("has 12 trades netting +6.82R = +$6,816.41", () => {
    expect(FIXTURE_TRADES).toHaveLength(FIXTURE_SUMMARY.trades);
    expect(sum(FIXTURE_TRADES.map((t) => t.r))).toBe(FIXTURE_SUMMARY.netR);
    expect(cumulativeR().at(-1)?.cumulative).toBe(FIXTURE_SUMMARY.netR);
    // Trade risk is about $1,000, not exactly, so dollars are not R × 1,000 (fixtures.md balance column).
    expect(Math.round(FIXTURE_SUMMARY.netUsd / 1000 * 100) / 100).toBe(FIXTURE_SUMMARY.netR);
  });

  it("is 7 W / 1 BE / 4 L with breakeven at ±0.1R", () => {
    const results = FIXTURE_TRADES.map((t) => resultOf(t.r));
    expect(results.filter((r) => r === "win")).toHaveLength(FIXTURE_SUMMARY.wins);
    expect(results.filter((r) => r === "breakeven")).toHaveLength(FIXTURE_SUMMARY.breakevens);
    expect(results.filter((r) => r === "loss")).toHaveLength(FIXTURE_SUMMARY.losses);
    expect(isBreakeven(FIXTURE_TRADES.find((t) => t.day === "11 Nov")!.r)).toBe(true);
  });

  it("win rate 58%, average R +0.57, average win +1.58R, average loss −1.05R", () => {
    const wins = FIXTURE_TRADES.filter((t) => resultOf(t.r) === "win").map((t) => t.r);
    const losses = FIXTURE_TRADES.filter((t) => resultOf(t.r) === "loss").map((t) => t.r);
    expect(Math.round((wins.length / FIXTURE_TRADES.length) * 100)).toBe(FIXTURE_SUMMARY.winRatePct);
    expect(Number((sum(FIXTURE_TRADES.map((t) => t.r)) / FIXTURE_TRADES.length).toFixed(2))).toBe(FIXTURE_SUMMARY.avgR);
    expect(Number((sum(wins) / wins.length).toFixed(2))).toBe(FIXTURE_SUMMARY.avgWinR);
    expect(Number((sum(losses) / losses.length).toFixed(2))).toBe(FIXTURE_SUMMARY.avgLossR);
  });

  it("by model: Traditional SMC +7.26R (4), SLQ −0.32R (6), SMC 2.0 −0.12R (2)", () => {
    expect(rOf((t) => t.model === "Traditional SMC")).toBe(7.26);
    expect(rOf((t) => t.model === "SLQ")).toBe(-0.32);
    expect(rOf((t) => t.model === "SMC 2.0")).toBe(-0.12);
    expect(FIXTURE_TRADES.filter((t) => t.model === "SLQ")).toHaveLength(6);
    expect(FIXTURE_TRADES.filter((t) => t.model === "Traditional SMC")).toHaveLength(4);
    expect(FIXTURE_TRADES.filter((t) => t.model === "SMC 2.0")).toHaveLength(2);
    const models = (["Traditional SMC", "SLQ", "SMC 2.0"] as const).map((m) => rByModel(m));
    expect(sum(models.map((m) => m.r))).toBe(FIXTURE_SUMMARY.netR);
    expect(rByModel()).toEqual({ r: FIXTURE_SUMMARY.netR, trades: FIXTURE_SUMMARY.trades });
  });

  it("weekly: 2–6 Nov +3.26R, 9–13 Nov +1.78R, 16–20 Nov +1.78R", () => {
    const day = (t: (typeof FIXTURE_TRADES)[number]) => Number(t.day.split(" ")[0]);
    expect(rOf((t) => day(t) <= 6)).toBe(3.26);
    expect(rOf((t) => day(t) >= 9 && day(t) <= 13)).toBe(1.78);
    expect(rOf((t) => day(t) >= 16)).toBe(1.78);
  });

  it("3/5 or below is always marked a rule break; the only other one carries an automatic fail", () => {
    for (const trade of FIXTURE_TRADES.filter((t) => t.reviewed)) {
      if (trade.stars! <= 3) expect(trade.ruleBreak, trade.day).toBe(true);
      if (trade.ruleBreak && trade.stars! > 3) expect(trade.autoFail, trade.day).not.toBeNull();
    }
  });

  it("rule breaks: 2, costing −2.11R", () => {
    expect(FIXTURE_TRADES.filter((t) => t.ruleBreak)).toHaveLength(FIXTURE_SUMMARY.ruleBreaks);
    expect(rOf((t) => t.ruleBreak)).toBe(FIXTURE_SUMMARY.ruleBreakCostR);
  });

  it("star pass rates I 100%, II 82%, III 91%, IV 91%, V 82% over the 11 reviewed trades", () => {
    const reviewed = FIXTURE_TRADES.filter((t) => t.reviewed);
    expect(reviewed).toHaveLength(11);
    const rates = [1, 2, 3, 4, 5].map((star) =>
      Math.round((reviewed.filter((t) => !t.failedStars.includes(star)).length / reviewed.length) * 100),
    );
    expect(rates).toEqual([...FIXTURE_SUMMARY.starPassRatesPct]);
    expect(Math.round(rates.reduce((a, b) => a + b, 0) / rates.length)).toBe(FIXTURE_SUMMARY.disciplineScore);
  });

  it("the Stars column equals five minus the failed stars", () => {
    for (const trade of FIXTURE_TRADES.filter((t) => t.reviewed)) {
      expect(5 - trade.failedStars.length, trade.day).toBe(trade.stars);
      expect(gradesFor(trade)?.filter((g) => g.passed), trade.day).toHaveLength(trade.stars!);
    }
    expect(gradesFor(FIXTURE_TRADES.at(-1)!)).toBeNull();
  });

  it("every Window value is what the core derives from the open time", () => {
    for (const trade of FIXTURE_TRADES) {
      const [hour, minute] = trade.time.split(":").map(Number) as [number, number];
      const open = zonedWallTimeToUtc(2026, 11, Number(trade.day.split(" ")[0]), hour, minute, TZ_UK);
      expect(deriveWindow(open), trade.day).toBe(trade.window);
      expect(deriveSession(open), trade.day).not.toBeNull();
    }
  });
});

describe("calendar data", () => {
  it("marks trade days and the two journaled no-trade days", () => {
    const days = calendarDays();
    expect(days[18]).toEqual({ r: -1.06, trades: 1, journaled: true });
    // Today is not journaled until the day is finished: the stated streak is 13, not 14.
    expect(days[19]).toEqual({ r: 1.95, trades: 1, journaled: false });
    expect(Object.values(days).filter((d) => d.journaled)).toHaveLength(FIXTURE_SUMMARY.journalingStreakDays);
    expect(days[4]).toEqual({ journaled: true });
    expect(days[10]).toEqual({ journaled: true });
    expect(days[7]).toBeUndefined();
  });
});

describe("chart data", () => {
  it("has one bar per traded day, summing to the month's net R", () => {
    const days = dailyR();
    expect(days).toHaveLength(12);
    expect(sum(days.map((d) => d.r))).toBe(FIXTURE_SUMMARY.netR);
  });

  it("day results follow the trades: 7 winning, 1 breakeven, 4 losing days", () => {
    expect(dayResults()).toEqual({ wins: 7, breakevens: 1, losses: 4 });
  });

  it("gross profit ÷ gross loss gives the stated profit factor (breakeven trade left out)", () => {
    const { profit, loss } = grossR();
    expect(profit).toBe(11.08);
    expect(loss).toBe(4.22);
    expect(Number((profit / loss).toFixed(2))).toBe(FIXTURE_SUMMARY.profitFactor);
  });

  it("drawdown is never above zero, is zero at each new peak, and is deepest at −1.09R", () => {
    const series = drawdownSeries();
    expect(series.every((p) => p.drawdown <= 0)).toBe(true);
    expect(series.at(-1)?.drawdown).toBe(0);
    expect(Math.min(...series.map((p) => p.drawdown))).toBe(-1.09);
  });

  it("every trade opens inside 07:00–16:00 UK", () => {
    for (const point of timePoints()) {
      expect(point.hour, point.label).toBeGreaterThanOrEqual(7);
      expect(point.hour, point.label).toBeLessThan(16);
    }
  });
});
