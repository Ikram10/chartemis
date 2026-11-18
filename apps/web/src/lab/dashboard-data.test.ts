import { describe, expect, it } from "vitest";
import { roundTo } from "@/lib/format";
import { VIEW_MODES } from "@/lib/view-mode";
import {
  averagesIn,
  balanceIn,
  calendarIn,
  cumulativeIn,
  dailyIn,
  drawdownIn,
  durationIn,
  monthStatsIn,
  netIn,
  recentTrades,
} from "./dashboard-data";
import { FIXTURE_SUMMARY, FIXTURE_TRADES } from "./fixtures";

describe("dashboard data in each view mode", () => {
  it("the month's net matches the Derived line in R and $, and in % of the starting balance", () => {
    expect(roundTo(netIn("r"))).toBe(FIXTURE_SUMMARY.netR);
    expect(roundTo(netIn("currency"))).toBe(FIXTURE_SUMMARY.netUsd);
    expect(roundTo(netIn("percent"))).toBe(roundTo((FIXTURE_SUMMARY.netUsd / 100_000) * 100));
  });

  it("gross pips add up the per-trade pips (+124.5 for the month)", () => {
    expect(roundTo(netIn("pips"), 1)).toBe(124.5);
  });

  it("averages in R match the Derived line", () => {
    const { win, loss } = averagesIn("r");
    expect(roundTo(win)).toBe(FIXTURE_SUMMARY.avgWinR);
    expect(roundTo(-loss)).toBe(FIXTURE_SUMMARY.avgLossR);
  });

  it("switching the mode never changes counts, days or win/loss colours", () => {
    for (const mode of VIEW_MODES) {
      const days = dailyIn(mode);
      expect(days, mode).toHaveLength(12);
      expect(days.map((d) => d.r)).toEqual(dailyIn("r").map((d) => d.r));
      expect(monthStatsIn(mode).days).toBe(12);
      expect(durationIn(mode)).toHaveLength(12);
    }
  });

  it("cumulative and drawdown end where the Derived line says, in R", () => {
    expect(roundTo(cumulativeIn("r").at(-1)!.cumulative)).toBe(FIXTURE_SUMMARY.netR);
    expect(roundTo(Math.min(...drawdownIn("r").map((p) => p.drawdown)))).toBe(FIXTURE_SUMMARY.deepestDrawdownR);
  });

  it("the balance runs from $100,000 to the stated end balance; % starts at 100", () => {
    const usd = balanceIn("currency");
    expect(usd.start).toBe(100_000);
    expect(usd.points.at(-1)!.balance).toBe(FIXTURE_SUMMARY.endBalance);
    expect(balanceIn("r").points.at(-1)!.balance).toBe(FIXTURE_SUMMARY.endBalance);
    expect(balanceIn("percent").start).toBe(100);
    expect(roundTo(balanceIn("percent").points.at(-1)!.balance)).toBe(110.55);
  });

  it("recent trades are the newest first", () => {
    expect(recentTrades(5).map((t) => t.day)).toEqual(["19 Nov", "18 Nov", "17 Nov", "16 Nov", "13 Nov"]);
  });

  it("durations run from open to the last exit", () => {
    expect(durationIn("r").find((p) => p.label === "5 Nov")?.minutes).toBe(155);
    expect(FIXTURE_TRADES.every((t) => t.durationMin > 0)).toBe(true);
  });

  it("the calendar carries the mode's amount next to the R that colours it", () => {
    const days = calendarIn("currency");
    expect(days[19]).toMatchObject({ trades: 1, value: 1950 });
    expect(days[4]).toEqual({ journaled: true });
  });
});
