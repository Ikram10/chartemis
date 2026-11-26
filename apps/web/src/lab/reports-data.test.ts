import { describe, expect, it } from "vitest";
import { roundTo, shownSign } from "@/lib/format";
import { FIXTURE_SUMMARY, FIXTURE_TRADES } from "./fixtures";
import { TRADE_ROWS } from "./trades-data";
import { byModel, calendarDayRs, dailyDrawdowns, dayResult, dayStats, longestDayStreak, longestStreak, realisedPath, recoveryFactor, maxDrawdown, monthHeadline, netRMean, performanceSeries, reportStats, tagReport, TAG_CATEGORIES } from "./reports-data";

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
    expect(r2(s.avgTrade!.r)).toBe(FIXTURE_SUMMARY.avgR);
    expect(r2(s.avgRealizedR!)).toBe(FIXTURE_SUMMARY.avgR);
    expect(r2(s.avgWin.r)).toBe(FIXTURE_SUMMARY.avgWinR);
    expect(r2(s.avgLoss.r)).toBe(FIXTURE_SUMMARY.avgLossR);
  });

  it("expectancy = sum(net R) ÷ closed trades, breakevens included (Q74)", () => {
    const total = FIXTURE_TRADES.reduce((a, t) => a + t.r, 0);
    expect(s.expectancyTrades).toBe(12);
    expect(s.expectancyR).toBeCloseTo(total / 12, 12);
    expect(s.expectancyR).toBe(s.avgRealizedR);
    expect(r2(s.expectancyR!)).toBe(FIXTURE_SUMMARY.avgR);
  });

  it("the expectancy mean counts a breakeven's cost and leaves out a trade with no R (Q74)", () => {
    const m = netRMean([1.95, -0.06, -1.05, null]);
    expect(m.trades).toBe(3);
    expect(m.value).toBeCloseTo(0.84 / 3, 12);
    expect(netRMean([null])).toEqual({ value: null, trades: 0 });
    // Q76: an average inside ±0.1R still takes its sign; a value shown as 0.00R has none.
    expect([0.08, -0.08, 0.004, -0.004, 0].map((v) => shownSign(v))).toEqual([1, -1, 0, 0, 0]);
    const noStop = { ...TRADE_ROWS[0]!, page: { ...TRADE_ROWS[0]!.page, rResult: { kind: "no-stop" } } } as unknown as (typeof TRADE_ROWS)[number];
    const none = reportStats([noStop]);
    expect([none.expectancyR, none.avgRealizedR, none.expectancyTrades, none.avgTrade]).toEqual([null, null, 0, null]);
  });

  it("max drawdown on the realised balance: −1.15R from the 5 Nov peak to 11 Nov, as % of peak equity", () => {
    const dd = maxDrawdown();
    expect(r2(dd.max.r)).toBe(FIXTURE_SUMMARY.deepestDrawdownR);
    expect([dd.from, dd.trough]).toEqual(["5 Nov", "11 Nov"]);
    const peakBalance = FIXTURE_TRADES.find((t) => t.day === "5 Nov")!.balanceAfter;
    const trough = FIXTURE_TRADES.find((t) => t.day === "11 Nov")!.balanceAfter;
    expect(dd.maxPct).toBeCloseTo(((trough - peakBalance) / peakBalance) * 100, 12);
  });

  it("drawdown episodes run from a new peak to the next; the average is the mean of their max depths", () => {
    const dd = maxDrawdown();
    // Peaks: 2 Nov, 5 Nov, 12 Nov, 17 Nov, 19 Nov (each a new high of the realised balance).
    expect(dd.episodes.map((e) => [e.from, e.trough, e.to])).toEqual([
      ["2 Nov", "3 Nov", "5 Nov"],
      ["5 Nov", "11 Nov", "12 Nov"],
      ["12 Nov", "16 Nov", "17 Nov"],
      ["17 Nov", "18 Nov", "19 Nov"],
    ]);
    const bal = (day: string) => FIXTURE_TRADES.find((t) => t.day === day)!.balanceAfter;
    const depth = (peak: string, trough: string) => ((bal(trough) - bal(peak)) / bal(peak)) * 100;
    const expected = (depth("2 Nov", "3 Nov") + depth("5 Nov", "11 Nov") + depth("12 Nov", "16 Nov") + depth("17 Nov", "18 Nov")) / 4;
    expect(dd.average!.pct).toBeCloseTo(expected, 12);
  });

  it("daily drawdown = worst realised net during the day ÷ the day's starting balance, against the −2% stop", () => {
    const dd = dailyDrawdowns();
    expect(dd.dailyStopPct).toBe(-2);
    const t18 = FIXTURE_TRADES.find((t) => t.day === "18 Nov")!;
    const d18 = dd.days.find((d) => d.day === "18 Nov")!;
    expect(d18.startBalance).toBeCloseTo(t18.balanceAfter - t18.net, 9);
    expect(d18.pct).toBeCloseTo((t18.net / (t18.balanceAfter - t18.net)) * 100, 9);
    // Half the commission is realised at entry, so a winning day's worst point is half its commission.
    const t12 = FIXTURE_TRADES.find((t) => t.day === "12 Nov")!;
    const d12 = dd.days.find((d) => d.day === "12 Nov")!;
    expect(d12.worstUsd).toBeCloseTo(-t12.commission / 2, 9);
    expect(dd.days.every((d) => d.pct <= 0)).toBe(true);
    expect(dd.max.pct).toBeGreaterThan(dd.dailyStopPct);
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

describe("Reports data: breakeven days and streaks (Ikram, 19 Nov 2026)", () => {
  it("realised path: half the commission at entry, the rest with each exit's lots; it ends on the day's net", () => {
    for (const row of TRADE_ROWS) {
      const path = realisedPath([row]);
      expect(path[0]).toBeCloseTo(-row.fixture.commission / 2, 9);
      expect(path.at(-1)).toBeCloseTo(row.fixture.net, 9);
    }
    // A partial exit realises only its closed lots: 17 Nov partial at 5R, then the trailed stop.
    const row17 = TRADE_ROWS.find((r) => r.fixture.day === "17 Nov")!;
    const partial = row17.page.executions[1]!;
    expect(realisedPath([row17])[1]).toBeCloseTo(-row17.fixture.commission / 2 + partial.gross! - (row17.fixture.commission / 2) * (partial.lots / row17.fixture.lots), 9);
  });

  it("a day's result uses its summed net R: within ±0.1R is breakeven, boundary included", () => {
    expect(dayResult([0.06, 0.04])).toBe("breakeven"); // +0.10R exactly
    expect(dayResult([-0.05, -0.05])).toBe("breakeven"); // −0.10R exactly
    expect(dayResult([0.05, 0.0501])).toBe("win");
    expect(dayResult([1.95, -1.9])).toBe("breakeven"); // a win and a loss that net out
  });

  it("a day is breakeven when its summed net R is within ±0.1R, boundary included", () => {
    const d = dayStats();
    expect(d.breakevenDays).toBe(3); // 6, 11 and 13 Nov: −0.06R, −0.04R, −0.06R
  });

  it("a breakeven neither extends nor breaks a streak", () => {
    expect(longestStreak(["win", "breakeven", "win"], "win")).toBe(2);
    expect(longestStreak(["loss", "breakeven", "loss", "win", "loss"], "loss")).toBe(2);
    expect(longestStreak(["breakeven", "breakeven"], "win")).toBe(0);
  });

  it("a W BE W sequence of trades is a run of 2 (the fixture month alternates, so it cannot tell the old rule from the new)", () => {
    const results = ["win", "breakeven", "win", "loss", "breakeven", "breakeven", "loss"] as const;
    expect(longestStreak(results, "win")).toBe(2);
    expect(longestStreak(results, "loss")).toBe(2);
  });

  it("the fixture month: W L W BE L BE W BE L W L W gives runs of 1 win and 1 loss", () => {
    const s = reportStats();
    expect([s.maxConsecutiveWins, s.maxConsecutiveLosses]).toEqual([1, 1]);
    const d = dayStats();
    expect([d.maxConsecutiveWinningDays, d.maxConsecutiveLosingDays]).toEqual([1, 1]);
  });
});

describe("Reports data: day streaks, daily drawdown average, recovery factor (Ikram, 19 Nov 2026)", () => {
  it("a breakeven day and a day with no trades neither break nor extend a day streak", () => {
    // win · no trades · breakeven (+0.05R) · win  →  2 winning days in a row
    expect(longestDayStreak([[1], [], [0.05], [1.2]], "win")).toBe(2);
    // loss · no trades · a win and a loss that net to −0.05R (breakeven) · loss  →  2 losing days in a row
    expect(longestDayStreak([[-1], [], [-1, 0.95], [-1]], "loss")).toBe(2);
    // a real win still breaks a losing run
    expect(longestDayStreak([[-1], [0.5], [-1]], "loss")).toBe(1);
  });

  it("the fixture month runs over calendar days 2–19 Nov: six days have no trades and are skipped", () => {
    const days = calendarDayRs();
    expect(days).toHaveLength(18);
    expect(days.filter((d) => d.length === 0)).toHaveLength(6); // 4, 7, 8, 10, 14, 15 Nov
    const d = dayStats();
    expect([d.maxConsecutiveWinningDays, d.maxConsecutiveLosingDays]).toEqual([longestDayStreak(days, "win"), longestDayStreak(days, "loss")]);
  });

  it("average daily drawdown = the mean over the 12 trading days, winning days included", () => {
    // One trade a day; half the commission is realised at entry, and every partial exit is a profit,
    // so each day's worst realised point is the lower of −commission/2 and the day's net.
    const expected =
      FIXTURE_TRADES.map((t) => (Math.min(-t.commission / 2, t.net) / (t.balanceAfter - t.net)) * 100).reduce((a, b) => a + b, 0) / FIXTURE_TRADES.length;
    const dd = dailyDrawdowns();
    expect(dd.days).toHaveLength(12);
    expect(dd.averagePct).toBeCloseTo(expected, 12);
    expect(dd.max.day).toBe("3 Nov");
  });

  it("recovery factor = net profit $ ÷ max realised drawdown $", () => {
    expect(recoveryFactor()).toBeCloseTo(FIXTURE_SUMMARY.netUsd / Math.abs(maxDrawdown().max.usd), 2);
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
