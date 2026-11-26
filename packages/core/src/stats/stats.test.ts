import { describe, expect, it } from "vitest";
import { dailyDrawdowns, maxDrawdown, realisedPath, recoveryFactor } from "./drawdown";
import { expectancyR, periodStats, reportStats, type StatTrade } from "./period";
import { dayResult, tradeResult } from "./result";
import { longestDayStreak, longestStreak } from "./streaks";

const at = (h: number, m = 0) => new Date(Date.UTC(2026, 10, 19, h, m));
/** A closed trade with a $1,000 risk; `r: null` is a No stop trade (its net is still real money). */
function trade(r: number | null, extra: Partial<StatTrade> = {}): StatTrade {
  const net = extra.net ?? (r ?? 0) * 1000;
  return {
    r,
    risk: r === null ? null : 1000,
    net,
    gross: net + 50,
    commission: 50,
    swap: 0,
    lots: 10,
    pips: net / 100,
    direction: "long",
    openedAt: at(8),
    closedAt: at(9),
    ...extra,
  };
}

describe("tradeResult and dayResult (±0.1R, boundary included)", () => {
  it("decides on net R, and a trade with no R has no result", () => {
    expect([tradeResult(0.1), tradeResult(-0.1), tradeResult(0.1000001), tradeResult(-2)]).toEqual(["breakeven", "breakeven", "win", "loss"]);
    expect(tradeResult(null)).toBeNull();
    expect(tradeResult(0.15, 0.2)).toBe("breakeven");
  });

  it("a day sums its trades' R, leaving out trades with no R; all-no-R has no result", () => {
    expect(dayResult([1.2, -1.15])).toBe("breakeven");
    expect(dayResult([0.06, 0.06])).toBe("win");
    expect(dayResult([0.5, null])).toBe("win");
    expect(dayResult([null, null])).toBeNull();
    expect(dayResult([])).toBeNull();
  });
});

describe("streaks", () => {
  it("a breakeven and a no-R trade neither extend nor break a run", () => {
    expect(longestStreak(["win", "breakeven", "win", null, "win", "loss", "win"], "win")).toBe(3);
    expect(longestStreak(["loss", null, "loss", "win", "loss"], "loss")).toBe(2);
  });

  it("day streaks skip empty, breakeven and all-no-R days", () => {
    expect(longestDayStreak([[1], [], [0.05], [null], [2], [-1], [1]], "win")).toBe(2);
  });
});

describe("periodStats and reportStats with nullable R (non-negotiable 2)", () => {
  const set = [trade(2), trade(-1.05), trade(0.05), trade(null, { net: 600 }), trade(1)];

  it("a No stop trade counts in the trade count and money, never in R or results", () => {
    const s = periodStats(set);
    expect(s).toMatchObject({ trades: 5, withR: 4, wins: 2, breakevens: 1, losses: 1 });
    expect(s.net.r).toBeCloseTo(2 - 1.05 + 0.05 + 1, 9);
    expect(s.net.money).toBeCloseTo(2000 - 1050 + 50 + 600 + 1000, 9);
    expect(s.winRatePct).toBeCloseTo(50, 9);
    expect(s.profitFactor).toBeCloseTo(3 / 1.05, 9);
    expect(s.commission).toBe(250);
  });

  it("expectancy = sum(net R) ÷ trades with R; none gives null", () => {
    expect(expectancyR(set.map((t) => t.r))).toEqual({ value: expect.closeTo(2 / 4, 9), trades: 4 });
    expect(expectancyR([null])).toEqual({ value: null, trades: 0 });
  });

  it("averages, largest and streaks leave the No stop trade out", () => {
    const s = reportStats(set);
    expect(s.avgWin!.r).toBeCloseTo(1.5, 9);
    expect(s.avgLoss!.r).toBeCloseTo(-1.05, 9);
    expect(s.avgTrade!.r).toBeCloseTo(0.5, 9);
    expect(s.avgTrade!.money).toBeCloseTo(2600 / 5, 9);
    expect([s.largestWin, s.largestLoss]).toEqual([0, 1]);
    expect(s.maxConsecutiveWins).toBe(1);
    expect(s.avgWinLossRatio).toBeCloseTo(1.5 / 1.05, 9);
    expect(s.avgHold.all).toBe(60);
  });

  it("an empty set and an all-no-R set give no R figures, not zeros", () => {
    const empty = reportStats([]);
    expect([empty.winRatePct, empty.profitFactor, empty.avgWin, empty.avgTrade, empty.expectancyR]).toEqual([null, null, null, null, null]);
    const noR = reportStats([trade(null, { net: -300 })]);
    expect(noR).toMatchObject({ trades: 1, withR: 0, winRatePct: null, expectancyR: null, expectancyTrades: 0 });
    expect(noR.avgTrade).toEqual({ r: null, money: -300, pips: -3 });
    expect(noR.net.money).toBe(-300);
  });
});

describe("drawdown", () => {
  const amount = (r: number, money: number) => ({ r, money, pips: 0 });

  it("measures from each new peak; an open episode counts; R depth sums only trades with R", () => {
    const d = maxDrawdown(
      [
        { label: "a", amount: amount(1, 1000) },
        { label: "b", amount: amount(-1, -1000) },
        { label: "c", amount: { r: null, money: -500, pips: 0 } }, // a No stop trade: money only
        { label: "d", amount: amount(3, 3000) },
        { label: "e", amount: amount(-0.5, -500) },
      ],
      100_000,
    );
    expect(d.episodes.map((e) => [e.from, e.trough, e.to])).toEqual([
      ["a", "c", "d"],
      ["d", "e", null],
    ]);
    expect(d.max).toEqual(amount(-1, -1500));
    expect(d.maxPct).toBeCloseTo((-1500 / 101_000) * 100, 9);
    expect(recoveryFactor(2000, d)).toBeCloseTo(2000 / 1500, 9);
  });

  it("a fall made only of No stop trades has no R depth, and the R average skips it", () => {
    const d = maxDrawdown(
      [
        { label: "a", amount: { r: null, money: -800, pips: 0 } },
        { label: "b", amount: amount(2, 2000) },
        { label: "c", amount: amount(-1, -1000) },
      ],
      100_000,
    );
    expect(d.episodes.map((e) => e.depth.r)).toEqual([null, -1]);
    expect(d.average!.amount.r).toBe(-1);
    expect(d.average!.amount.money).toBe(-900);
  });

  it("no fall, no drawdown and no recovery factor", () => {
    const d = maxDrawdown([{ label: "a", amount: amount(1, 1000) }], 100_000);
    expect(d).toMatchObject({ maxPct: 0, episodes: [], average: null });
    expect(recoveryFactor(1000, d)).toBeNull();
  });

  it("realised path: half the commission at entry, half with each exit's lots; ends on net", () => {
    const t = { commission: 50, lots: 10, fills: [{ lots: 10, gross: null }, { lots: 5, gross: 600 }, { lots: 5, gross: -100 }] };
    expect(realisedPath([t])).toEqual([-25, 562.5, 450]);
    const dd = dailyDrawdowns([{ day: "2026-11-19", startBalance: 100_000, trades: [t] }, { day: "2026-11-20", startBalance: 100_450, trades: [] }], -2);
    expect(dd.days).toHaveLength(1);
    expect(dd.max).toMatchObject({ day: "2026-11-19", worst: -25, pct: expect.closeTo(-0.025, 9) });
    expect(dd.averagePct).toBeCloseTo(-0.025, 9);
    expect(dailyDrawdowns([], null)).toEqual({ days: [], max: null, averagePct: null, dailyStopPct: null });
  });
});
