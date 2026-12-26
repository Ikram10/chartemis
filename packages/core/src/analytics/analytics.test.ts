import { describe, expect, it } from "vitest";
import { byModel, compareSide, deepestFallR, groupLines } from "./groups";
import { yearCalendar, monthCalendar } from "./calendar";
import { addDays, daysBetween, mondayOf, weekdayOf } from "./dates";
import { dayStats, performanceSeries, tradeDays } from "./days";
import { filterTrades, isEmptyFilter, matchesFilter } from "./filter";
import { CONSISTENCY_WORST, consistencyPct, healthAxisScore, healthScore } from "./health";
import { dueRecaps, recapFigures } from "./recaps";
import { tagReport } from "./tags";
import type { AnalyticsTrade } from "./trade";

/** A closed trade on `day` with a $1,000 risk; `r: null` is a No stop trade (its net is still real money). */
function trade(day: string, r: number | null, extra: Partial<AnalyticsTrade> = {}): AnalyticsTrade {
  const net = extra.net ?? (r ?? 0.5) * 1000;
  const at = new Date(`${day}T09:00:00Z`);
  return {
    id: `${day}-${r}-${Math.random()}`,
    r,
    risk: r === null ? null : 1000,
    net,
    gross: net + 50,
    commission: 50,
    swap: 0,
    lots: 10,
    pips: net / 100,
    direction: "long",
    openedAt: new Date(at.getTime() - 3_600_000),
    closedAt: at,
    symbol: "EUR/USD",
    day,
    opened: { day, weekday: weekdayOf(day), hour: 8, minute: 0 },
    model: "SLQ",
    discretionary: false,
    session: "london",
    window: "8 - 9am",
    tags: [],
    graded: true,
    ruleBreak: false,
    hardRuleMissed: false,
    aPlus: false,
    ...extra,
  };
}

describe("day keys", () => {
  it("weeks start on Monday; ranges include both ends", () => {
    expect(weekdayOf("2026-11-16")).toBe(0);
    expect(weekdayOf("2026-11-22")).toBe(6);
    expect(mondayOf("2026-11-22")).toBe("2026-11-16");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2026-11-30", "2026-12-02")).toEqual(["2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(daysBetween("2026-11-03", "2026-11-02")).toEqual([]);
  });
});

describe("dayStats (nullable R, Q46/Q47)", () => {
  it("a day of only no-R trades has no result: counted as a trading day, left out of the win rate and streaks", () => {
    const s = dayStats([trade("2026-11-02", 1), trade("2026-11-03", null), trade("2026-11-04", 1)]);
    expect(s.tradingDays).toBe(3);
    expect(s.daysWithResult).toBe(2);
    expect(s.dayWinRatePct).toBe(100);
    expect(s.maxConsecutiveWinningDays).toBe(2); // the no-R day neither breaks nor extends
    expect(s.avgDay?.r).toBe(1); // R over days with R, never counting the no-R day as 0R
    expect(s.avgDay?.money).toBeCloseTo((1000 + 500 + 1000) / 3);
  });

  it("a breakeven day at exactly ±0.1R neither extends nor breaks a run", () => {
    const s = dayStats([trade("2026-11-02", 1), trade("2026-11-03", -0.1), trade("2026-11-04", 2), trade("2026-11-05", -1)]);
    expect(s.breakevenDays).toBe(1);
    expect(s.maxConsecutiveWinningDays).toBe(2);
    expect(s.bestDay?.day).toBe("2026-11-04");
    expect(s.worstDay?.day).toBe("2026-11-05");
  });

  it("no trades gives no figures, never 0", () => {
    const s = dayStats([]);
    expect([s.dayWinRatePct, s.avgDay, s.bestDay, s.avgDailyVolume]).toEqual([null, null, null, null]);
  });

  it("groups trades by close day, oldest first", () => {
    expect(tradeDays([trade("2026-11-05", 1), trade("2026-11-02", 1)]).map((d) => d.day)).toEqual(["2026-11-02", "2026-11-05"]);
  });
});

describe("performanceSeries", () => {
  it("groups by Monday week and month with a running cumulative", () => {
    const t = [trade("2026-11-27", 1), trade("2026-11-30", 2), trade("2026-12-01", -1)];
    expect(performanceSeries(t, "week").map((p) => [p.key, p.net.r, p.cumulative.r])).toEqual([
      ["2026-11-23", 1, 1],
      ["2026-11-30", 1, 2],
    ]);
    expect(performanceSeries(t, "month").map((p) => p.key)).toEqual(["2026-11", "2026-12"]);
  });

  it("a period of only no-R trades has no win rate or expectancy", () => {
    const [p] = performanceSeries([trade("2026-11-02", null)], "day");
    expect([p!.winRatePct, p!.expectancy, p!.expectancyTrades]).toEqual([null, null, 0]);
  });
});

describe("tagReport", () => {
  const m = (v: string) => [{ category: "mistakes", value: v }];
  it("mistake cost is against clean graded trades with an R, ranked by cost (Q43)", () => {
    const t = [
      trade("2026-11-02", 2), // clean
      trade("2026-11-03", 0), // clean -> base 1
      trade("2026-11-04", -1, { tags: m("market chased") }),
      trade("2026-11-05", 3, { tags: m("pre-target exit") }),
      trade("2026-11-06", 5, { graded: false }), // not graded: not clean
      trade("2026-11-09", null, { tags: m("market chased") }), // no R: counted, left out of cost
    ];
    const r = tagReport(t, "mistakes", { mistakes: true });
    expect([r.cleanAvgR, r.cleanTrades]).toEqual([1, 2]);
    expect(r.rows.map((x) => [x.value, x.trades, x.withR, x.costR])).toEqual([
      ["market chased", 2, 1, -2],
      ["pre-target exit", 1, 1, 2],
    ]);
  });

  it("clean = no Mistakes tag and no rule break; mistake-free discretionary trades count (Q154)", () => {
    const t = [
      trade("2026-11-02", 2), // clean
      trade("2026-11-03", 1, { discretionary: true }), // discretionary, mistake-free: clean
      trade("2026-11-04", -1, { ruleBreak: true }), // rule break with no tag: not clean
      trade("2026-11-06", 4, { discretionary: true, hardRuleMissed: true }), // discretionary, hard rule missed: not clean
      trade("2026-11-05", -1, { tags: m("x") }),
    ];
    const r = tagReport(t, "mistakes", { mistakes: true });
    expect([r.cleanAvgR, r.cleanTrades]).toEqual([1.5, 2]);
    // the Discretionary filter runs first, so leaving them out shrinks the baseline
    const r2 = tagReport(filterTrades(t, { discretionary: "exclude" }), "mistakes", { mistakes: true });
    expect([r2.cleanAvgR, r2.cleanTrades]).toEqual([2, 1]);
  });

  it("no clean trade gives no baseline and no cost", () => {
    const r = tagReport([trade("2026-11-04", -1, { tags: m("x") })], "mistakes", { mistakes: true });
    expect(r.cleanTrades).toBe(0);
    expect(r.rows[0]!.costR).toBeUndefined();
  });

  it("adds a none bucket for untagged trades, left out of the headline", () => {
    const t = [trade("2026-11-02", 1, { tags: [{ category: "window", value: "8 - 9am" }] }), trade("2026-11-03", -1)];
    const r = tagReport(t, "window", { noneLabel: "No window" });
    expect(r.rows.map((x) => [x.value, x.none])).toEqual([
      ["8 - 9am", false],
      ["No window", true],
    ]);
    expect(r.headline?.least.value).toBe("8 - 9am");
  });

  it("win rate is over trades with an R; ties are counted", () => {
    const t = [trade("2026-11-02", 1, { tags: [{ category: "s", value: "a" }] }), trade("2026-11-02", null, { tags: [{ category: "s", value: "a" }] }), trade("2026-11-03", 1, { tags: [{ category: "s", value: "b" }] })];
    const r = tagReport(t, "s");
    expect(r.rows.find((x) => x.value === "a")!.winRatePct).toBe(100);
    expect(r.headline!.ties.best).toBe(2);
  });
});

describe("groups and compare", () => {
  it("deepest fall skips no-R trades and starts from zero", () => {
    expect(deepestFallR([trade("2026-11-02", 2), trade("2026-11-03", null), trade("2026-11-04", -3), trade("2026-11-05", 1)])).toBe(-3);
    expect(deepestFallR([trade("2026-11-02", 1)])).toBe(0);
  });

  it("group lines leave null keys out and average R over trades with an R", () => {
    const lines = groupLines([trade("2026-11-02", 1), trade("2026-11-03", null), trade("2026-11-04", 1, { model: null })], (t) => t.model);
    expect(lines).toEqual([{ name: "SLQ", trades: 2, withR: 1, winRatePct: 100, avgR: 1 }]);
  });

  it("a compare side carries its cumulative net", () => {
    const s = compareSide("A", [trade("2026-11-02", 1), trade("2026-11-03", -0.5)]);
    expect(s.cumulative.map((c) => c.cum.r)).toEqual([1, 0.5]);
  });
});

describe("calendar", () => {
  it("Monday-first months, blank days with no trades", () => {
    const nov = monthCalendar([trade("2026-11-19", 1)], 2026, 11);
    expect(nov.label).toBe("November");
    expect(nov.weeks[0]!.slice(0, 6)).toEqual([null, null, null, null, null, null]); // 1 Nov 2026 is a Sunday
    const cell = nov.weeks.flat().find((c) => c?.date === "2026-11-19")!;
    expect([cell.result, cell.trades]).toEqual(["win", 1]);
    expect(nov.weeks.flat().find((c) => c?.date === "2026-11-20")!.result).toBeNull();
    expect(yearCalendar([], 2027)).toHaveLength(12);
  });
});

describe("recaps (feature-parity, 19 Nov 2026)", () => {
  const week = (monday: string, n: number) => Array.from({ length: n }, (_, i) => trade(addDays(monday, i % 5), 1));
  it("weekly due the Monday after a week with 4+ trades; monthly once the month ends", () => {
    const t = [...week("2026-11-02", 4), ...week("2026-11-09", 3), ...week("2026-11-16", 5)];
    expect(dueRecaps(t, "2026-11-23").map((p) => [p.kind, p.from])).toEqual([
      ["weekly", "2026-11-16"],
      ["weekly", "2026-11-02"],
    ]);
    expect(dueRecaps(t, "2026-11-22").map((p) => p.from)).toEqual(["2026-11-02"]);
    expect(dueRecaps(t, "2026-12-01").map((p) => [p.kind, p.from])).toEqual([
      ["monthly", "2026-11-01"],
      ["weekly", "2026-11-16"],
      ["weekly", "2026-11-02"],
    ]);
  });

  it("weekend trades don't count toward a Mon–Fri week", () => {
    const t = [...week("2026-11-02", 3), trade("2026-11-07", 1)];
    expect(dueRecaps(t, "2026-11-30")).toEqual([]);
  });

  it("fix this first: the costliest mistake, or no baseline", () => {
    const t = [trade("2026-11-02", 1), trade("2026-11-03", -1, { tags: [{ category: "mistakes", value: "x" }], ruleBreak: true })];
    const r = recapFigures(t, { mistakesCategory: "mistakes", setupOf: () => "s" });
    expect(r.fixFirst).toEqual({ kind: "cost", value: "x", costR: -2, trades: 1, cleanTrades: 1, cleanAvgR: 1 });
    expect(r.ruleBreaks.netR).toBe(-1);
    const none = recapFigures([trade("2026-11-03", -1, { tags: [{ category: "mistakes", value: "x" }] })], { mistakesCategory: "mistakes", setupOf: () => null });
    expect(none.fixFirst).toEqual({ kind: "no-baseline" });
  });
});

describe("health score (29 Nov 2026, Q9/Q12)", () => {
  it("ratio bands interpolate, with no jump below 1.8", () => {
    expect(healthAxisScore("recoveryFactor", Number.POSITIVE_INFINITY)).toBe(100);
    expect(healthAxisScore("profitFactor", Number.POSITIVE_INFINITY)).toBeNull();
    expect(healthAxisScore("recoveryFactor", Number.NaN)).toBeNull();
    expect(healthAxisScore("profitFactor", 2.6)).toBe(100);
    expect(healthAxisScore("profitFactor", 2.4)).toBe(90);
    expect(healthAxisScore("profitFactor", 1.8)).toBe(50);
    expect(healthAxisScore("profitFactor", 1.4)).toBeCloseTo(25);
    expect(healthAxisScore("profitFactor", 1.0)).toBe(0);
    expect(healthAxisScore("avgWinLoss", 0.5)).toBe(0);
  });

  it("drawdown and consistency are clamped to 0–100; win rate caps at 60", () => {
    expect(healthAxisScore("maxDrawdown", -1.15)).toBeCloseTo(98.85);
    expect(healthAxisScore("maxDrawdown", 140)).toBe(0);
    expect(healthAxisScore("consistency", 250)).toBe(0);
    expect(healthAxisScore("winRate", 75)).toBe(100);
    expect(healthAxisScore("winRate", 30)).toBe(50);
  });

  it("recovery bands as documented", () => {
    expect([3.5, 3.0, 2.5, 1.0, 0.9].map((v) => healthAxisScore("recoveryFactor", v))).toEqual([100, 70, 60, 1, 0]);
  });

  it("an axis with no data is left out of the weighted mean, never 0", () => {
    const h = healthScore({ profitFactor: 2.6, avgWinLoss: null, maxDrawdownPct: 0, winRatePct: 60, recoveryFactor: null, consistencyPct: null });
    expect(h.score).toBe(100);
    expect(h.axes.find((a) => a.key === "avgWinLoss")!.score).toBeNull();
    expect(healthScore({ profitFactor: null, avgWinLoss: null, maxDrawdownPct: null, winRatePct: null, recoveryFactor: null, consistencyPct: null }).score).toBeNull();
  });

  it("consistency = σ ÷ total × 100; the axis scores 0 when the period can't be consistent (Q153)", () => {
    expect(consistencyPct([100, 100])).toBe(0);
    expect(consistencyPct([300, 100])).toBeCloseTo(25);
    expect(consistencyPct([])).toBeNull();
    // net losing or flat
    expect(consistencyPct([-300, 100])).toBe(CONSISTENCY_WORST);
    expect(consistencyPct([100, -100])).toBe(CONSISTENCY_WORST);
    // fewer than two profitable days
    expect(consistencyPct([500])).toBe(CONSISTENCY_WORST);
    expect(consistencyPct([500, -100, 0])).toBe(CONSISTENCY_WORST);
    // best day ≥ the period's net (two profitable days, losses offset the second)
    expect(consistencyPct([400, 100, -100])).toBe(CONSISTENCY_WORST);
    // all flat, or one losing day
    expect(consistencyPct([0, 0])).toBe(CONSISTENCY_WORST);
    expect(consistencyPct([-100])).toBe(CONSISTENCY_WORST);
    // a non-finite day: no value, so the axis is left out
    expect(consistencyPct([NaN, 100, 100])).toBeNull();
    expect(healthAxisScore("consistency", consistencyPct([NaN, 100, 100]))).toBeNull();
    for (const p of [[-300, 100], [500], [400, 100, -100], [0, 0], [-100]]) expect(healthAxisScore("consistency", consistencyPct(p))).toBe(0);
  });
});

describe("filter", () => {
  const t = [
    trade("2026-11-02", 1, { tags: [{ category: "setups", value: "a" }], direction: "short" }),
    trade("2026-11-03", -1, { model: null, discretionary: true }),
    trade("2026-11-04", null, { window: null }),
  ];
  it("counts discretionary trades by default, and can leave them out or keep only them", () => {
    expect(filterTrades(t, {})).toHaveLength(3);
    expect(filterTrades(t, { discretionary: "exclude" })).toHaveLength(2);
    expect(filterTrades(t, { discretionary: "only" })).toHaveLength(1);
  });

  it("a result filter never matches a trade with no R", () => {
    expect(filterTrades(t, { results: ["win", "loss", "breakeven"] })).toHaveLength(2);
    expect(filterTrades(t, { hasR: false })).toHaveLength(1);
  });

  it("finds unconfirmed imported stops, and never counts an unread or missing one as either", () => {
    const stops = [trade("2026-11-02", 1, { stopConfirmed: false }), trade("2026-11-03", 1, { stopConfirmed: true }), trade("2026-11-04", null, { stopConfirmed: null }), trade("2026-11-05", 1)];
    expect(filterTrades(stops, { stopConfirmed: false }).map((x) => x.day)).toEqual(["2026-11-02"]);
    expect(filterTrades(stops, { stopConfirmed: true }).map((x) => x.day)).toEqual(["2026-11-03"]);
    expect(filterTrades(stops, {})).toHaveLength(4);
  });

  it("matches tags, sides, models, windows (null = none) and day ranges", () => {
    expect(filterTrades(t, { tags: { setups: ["a", "b"] } })).toHaveLength(1);
    expect(filterTrades(t, { hasR: false, discretionary: "exclude" })).toHaveLength(1);
    expect(filterTrades(t, { sides: ["short"] })).toHaveLength(1);
    expect(filterTrades(t, { models: [null] })).toHaveLength(1);
    expect(filterTrades(t, { windows: [null] })).toHaveLength(1);
    expect(filterTrades(t, { from: "2026-11-03", to: "2026-11-04" })).toHaveLength(2);
    expect(matchesFilter(t[0]!, { r: { min: 0.5 } })).toBe(true);
    expect(matchesFilter(t[2]!, { r: { min: -5 } })).toBe(false);
  });

  it("knows an empty filter", () => {
    expect(isEmptyFilter({})).toBe(true);
    expect(isEmptyFilter({ discretionary: "include", symbols: [], tags: { x: [] }, r: {} })).toBe(true);
    expect(isEmptyFilter({ hasR: true })).toBe(false);
    expect(isEmptyFilter({ discretionary: "exclude" })).toBe(false);
  });
});

describe("rules-audit follow-ups (5A)", () => {
  it("model figures leave discretionary trades out (Q140)", () => {
    const t = [trade("2026-11-02", 1), trade("2026-11-03", -1, { discretionary: true })];
    expect(byModel(t).map((m) => [m.model, m.trades.length])).toEqual([["SLQ", 1]]);
    expect(recapFigures(t, { mistakesCategory: "m", setupOf: () => null }).byModel.map((l) => l.trades)).toEqual([1]);
  });

  it("fix this first counts the mistake trades the cost was measured on; rule-break net R is null with no R", () => {
    const m = [{ category: "mistakes", value: "x" }];
    const t = [trade("2026-11-02", 1), trade("2026-11-03", -1, { tags: m }), trade("2026-11-04", null, { tags: m, ruleBreak: true })];
    const r = recapFigures(t, { mistakesCategory: "mistakes", setupOf: () => null });
    expect(r.fixFirst).toMatchObject({ kind: "cost", trades: 1 });
    expect(r.ruleBreaks.netR).toBeNull();
  });

  it("a field (session, window) can be reported like a tag, with its none bucket", () => {
    const t = [trade("2026-11-02", 1), trade("2026-11-03", -1, { window: null })];
    const r = tagReport(t, "window", { valuesOf: (x) => (x.window ? [x.window] : []), noneLabel: "No window" });
    expect(r.rows.map((x) => [x.value, x.trades])).toEqual([
      ["8 - 9am", 1],
      ["No window", 1],
    ]);
  });
});

describe("execution stars filter (0036)", () => {
  const t = [trade("2026-11-02", 1, { graded: true, executionStars: 4 }), trade("2026-11-03", -1, { graded: true, executionStars: null }), trade("2026-11-04", 1, { graded: false })];
  it("picks ratings, and Not rated means graded with no rating", () => {
    expect(filterTrades(t, { stars: [4] })).toHaveLength(1);
    expect(filterTrades(t, { stars: ["none"] }).map((x) => x.day)).toEqual(["2026-11-03"]);
    expect(filterTrades(t, { stars: [4, "none"] })).toHaveLength(2);
    expect(filterTrades(t, { stars: [] })).toHaveLength(3);
  });
});

describe("rules missed filter (N05)", () => {
  const missedBoth = trade("2026-11-02", -1, { missedRuleIds: ["r1", "r2"] });
  const missedOne = trade("2026-11-03", 0.5, { missedRuleIds: ["r2"] });
  const keptAll = trade("2026-11-04", 1, { missedRuleIds: [] });
  const ungraded = trade("2026-11-05", 1, { graded: false });

  it("matches a trade whose stored grade missed any listed rule", () => {
    expect(filterTrades([missedBoth, missedOne, keptAll, ungraded], { rulesMissed: ["r1"] })).toEqual([missedBoth]);
    expect(filterTrades([missedBoth, missedOne, keptAll, ungraded], { rulesMissed: ["r1", "r2"] })).toEqual([missedBoth, missedOne]);
  });

  it("never matches a trade with no missed rules read, and narrows nothing when empty", () => {
    expect(matchesFilter(ungraded, { rulesMissed: ["r1"] })).toBe(false);
    expect(matchesFilter(keptAll, { rulesMissed: [] })).toBe(true);
    expect(isEmptyFilter({ rulesMissed: [] })).toBe(true);
    expect(isEmptyFilter({ rulesMissed: ["r1"] })).toBe(false);
  });
});
