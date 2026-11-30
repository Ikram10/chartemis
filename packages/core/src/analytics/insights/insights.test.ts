import { describe, expect, it } from "vitest";
import { weekdayOf, addDays } from "../dates";
import { filterTrades } from "../filter";
import { DAY_INSIGHT_KEYS, INSIGHTS, INSIGHT_THRESHOLDS, TRADE_INSIGHT_KEYS } from "./catalogue";
import { baselineFor, dayInsights, excursionInR, insightCounts, insightsFor, insightsOfTrade, tradeInsights, type InsightTrade } from "./engine";

let seq = 0;
/** A closed long on `day`, opened at `at` (UTC), held `holdMin`, $1,000 risk, one entry and one exit. */
function trade(day: string, r: number | null, o: Partial<InsightTrade> & { at?: string; holdMin?: number; exits?: number; entries?: number } = {}): InsightTrade {
  const { at = "08:00", holdMin = 30, exits = 1, entries = 1, ...rest } = o;
  const [h, m] = at.split(":").map(Number) as [number, number];
  const openedAt = new Date(`${day}T${at}:00Z`);
  const closedAt = new Date(openedAt.getTime() + holdMin * 60_000);
  const lots = rest.lots ?? 10;
  const commission = 50;
  const net = rest.net ?? (r ?? 0.5) * 1000;
  const gross = rest.gross ?? net + commission;
  const fills = [
    ...Array.from({ length: entries }, (_, i) => ({ at: new Date(openedAt.getTime() + i * 1000), side: "entry" as const, lots: lots / entries, gross: null })),
    ...Array.from({ length: exits }, (_, i) => ({ at: new Date(closedAt.getTime() - (exits - 1 - i) * 1000), side: "exit" as const, lots: lots / exits, gross: gross / exits })),
  ];
  return {
    id: `t${++seq}`,
    r,
    risk: r === null ? null : 1000,
    net,
    gross,
    commission,
    swap: 0,
    lots,
    pips: 0,
    direction: "long",
    openedAt,
    closedAt,
    symbol: "EUR/USD",
    day,
    opened: { day, weekday: weekdayOf(day), hour: h, minute: m },
    model: "SLQ",
    discretionary: false,
    session: "london",
    window: "8 - 9am",
    tags: [],
    graded: true,
    ruleBreak: false,
    hardRuleMissed: false,
    aPlus: false,
    fills,
    excursionR: null,
    ...rest,
  };
}

/** Ten history trades on the ten days before `day`: 5 wins of +2R held 60 min, 5 losses of −1R held 20 min, 10 lots. */
const history = (day: string) =>
  Array.from({ length: 10 }, (_, i) => (i % 2 === 0 ? trade(addDays(day, -(i + 1)), 2, { holdMin: 60 }) : trade(addDays(day, -(i + 1)), -1, { holdMin: 20 })));

const D = "2026-11-20";
const keys = (xs: readonly { key: string }[]) => xs.map((x) => x.key);

describe("catalogue", () => {
  it("lists 11 trade and 15 day insights, each with its level", () => {
    expect(TRADE_INSIGHT_KEYS).toHaveLength(11);
    expect(DAY_INSIGHT_KEYS).toHaveLength(15);
    for (const k of TRADE_INSIGHT_KEYS) expect(INSIGHTS[k].level).toBe("trade");
    for (const k of DAY_INSIGHT_KEYS) expect(INSIGHTS[k].level).toBe("day");
  });
});

describe("baselineFor", () => {
  it("reads only the 60 days before the day, and needs 10 trades", () => {
    const h = history(D);
    const b = baselineFor(D, h)!;
    expect(b.trades).toBe(10);
    expect(b.averageHoldMin).toBe(40);
    expect(b.averageWinnerHoldMin).toBe(60);
    expect(b.averageWinR).toBe(2);
    expect(b.tradesPerDay).toBe(1);
    expect(baselineFor(D, h.slice(1))).toBeNull();
    expect(baselineFor(D, [...h.slice(1), trade(D, 1)])).toBeNull(); // the day itself never counts
    expect(baselineFor(D, [...h.slice(1), trade(addDays(D, -61), 1)])).toBeNull(); // 61 days back is out
    expect(baselineFor(D, [...h.slice(1), trade(addDays(D, -60), 1)])).not.toBeNull(); // 60 is in
  });
});

describe("trade insights", () => {
  const base = baselineFor(D, history(D))!;
  const run = (t: InsightTrade, prev: InsightTrade | null = null) => keys(tradeInsights(t, base, prev));

  it("Exceeded average hold time at exactly 2× the average, not below", () => {
    expect(run(trade(D, 1, { holdMin: 80 }))).toContain("exceeded-average-hold");
    expect(run(trade(D, 1, { holdMin: 79 }))).not.toContain("exceeded-average-hold");
  });

  it("Held loser long at 1.5× the average winner's hold, losses only", () => {
    expect(run(trade(D, -1, { holdMin: 90 }))).toContain("held-loser-long");
    expect(run(trade(D, -1, { holdMin: 89 }))).not.toContain("held-loser-long");
    expect(run(trade(D, 1, { holdMin: 90 }))).not.toContain("held-loser-long");
    expect(run(trade(D, null, { holdMin: 90 }))).not.toContain("held-loser-long");
  });

  it("Loss streak, short gap within 15 minutes of the previous loss", () => {
    const prev = trade(D, -1, { at: "08:00", holdMin: 10 });
    expect(run(trade(D, -1, { at: "08:25" }), prev)).toContain("loss-streak-short-gap");
    expect(run(trade(D, -1, { at: "08:26" }), prev)).not.toContain("loss-streak-short-gap");
    expect(run(trade(D, 1, { at: "08:15" }), prev)).not.toContain("loss-streak-short-gap");
    expect(run(trade(D, -1, { at: "08:15" }), trade(D, 1, { at: "08:00", holdMin: 10 }))).not.toContain("loss-streak-short-gap");
  });

  it("Scale in and scale out count fills, with no history needed", () => {
    expect(keys(tradeInsights(trade(D, 1, { entries: 2, exits: 2 }), null, null))).toEqual(["scale-in", "scale-out"]);
  });

  it("Unusual volume at 1.5× or 0.5× your average lots", () => {
    expect(run(trade(D, 1, { lots: 15 }))).toContain("unusual-volume");
    expect(run(trade(D, 1, { lots: 14.9 }))).not.toContain("unusual-volume");
    expect(run(trade(D, 1, { lots: 5 }))).toContain("unusual-volume");
    expect(run(trade(D, 1, { lots: 5.1 }))).not.toContain("unusual-volume");
  });

  it("skips every comparison with your average without enough history", () => {
    expect(keys(tradeInsights(trade(D, -1, { holdMin: 500, lots: 50 }), null, null))).toEqual([]);
  });

  it("MFE: peak above your average win but closed below it", () => {
    // Gross with gross: your average win is +2R net, +2.05R gross ($50 costs on $1,000 risk).
    expect(base.averageWinGrossR).toBeCloseTo(2.05);
    expect(run(trade(D, 1, { excursionR: { mae: 0.2, mfe: 2.06 } }))).toContain("peak-above-average-win");
    expect(run(trade(D, 1, { excursionR: { mae: 0.2, mfe: 2.05 } }))).not.toContain("peak-above-average-win");
  });

  it("MFE: Maximise your profit below half the MFE (gross R)", () => {
    // gross R = (1000 + 50) / 1000 = 1.05
    expect(run(trade(D, 1, { excursionR: { mae: 0.2, mfe: 2.11 } }))).toContain("maximise-profit");
    expect(run(trade(D, 1, { excursionR: { mae: 0.2, mfe: 2.1 } }))).not.toContain("maximise-profit");
  });

  it("MAE: no drawdown, drawdown exceeds profit, small drawdown for the profit (one at most)", () => {
    expect(run(trade(D, 1, { excursionR: { mae: 0, mfe: 1.1 } }))).toContain("no-drawdown");
    expect(run(trade(D, 1, { excursionR: { mae: 1.2, mfe: 1.1 } }))).toContain("drawdown-exceeds-profit");
    expect(run(trade(D, 1, { excursionR: { mae: 0.5, mfe: 1.1 } }))).toContain("drawdown-vs-profit-positive");
    expect(run(trade(D, 1, { excursionR: { mae: 0.51, mfe: 1.1 } })).filter((k) => k.includes("drawdown"))).toEqual([]);
    expect(run(trade(D, -1, { excursionR: { mae: 1, mfe: 0.3 } })).filter((k) => k.includes("drawdown"))).toEqual([]);
  });

  it("excursionInR measures from entry in stop distances, both sides", () => {
    expect(excursionInR({ direction: "long", entry: 1.1, stop: 1.099, mae: 1.0995, mfe: 1.103 })).toEqual({ mae: expect.closeTo(0.5), mfe: expect.closeTo(3) });
    expect(excursionInR({ direction: "short", entry: 1.1, stop: 1.101, mae: 1.1005, mfe: 1.098 })).toEqual({ mae: expect.closeTo(0.5), mfe: expect.closeTo(2) });
    expect(excursionInR({ direction: "long", entry: 1.1, stop: 1.1, mae: 1.1, mfe: 1.1 })).toBeNull();
  });
});

describe("day insights", () => {
  const h = history(D);
  const base = baselineFor(D, h)!;
  const ctx = { history: h, dailyStopPct: -2, dayStartBalance: new Map([[D, 100_000]]) };
  const run = (ts: InsightTrade[], c: Partial<typeof ctx> & { perfectDays?: Set<string> } = {}) => keys(dayInsights(D, ts, base, { ...ctx, ...c }));

  it("Average loss exceeds average win", () => {
    expect(run([trade(D, 1), trade(D, -1.2, { at: "09:00" })])).toContain("average-loss-exceeds-average-win");
    expect(run([trade(D, 1), trade(D, -1, { at: "09:00" })])).not.toContain("average-loss-exceeds-average-win");
    expect(run([trade(D, -1.2)])).not.toContain("average-loss-exceeds-average-win");
  });

  it("Deep in drawdown at 75% of the daily stop (−1.5% of a −2% stop)", () => {
    // gross −1450 with $50 commission: path −25, −1500 = −1.5%
    expect(run([trade(D, -1.5, { net: -1500, gross: -1450 })])).toContain("deep-in-drawdown");
    expect(run([trade(D, -1.49, { net: -1490, gross: -1440 })])).not.toContain("deep-in-drawdown");
    expect(run([trade(D, -1.5, { net: -1500, gross: -1450 })], { dailyStopPct: null as unknown as number })).not.toContain("deep-in-drawdown");
  });

  it("Flip-flop: the result after each exit changes sign twice", () => {
    const win = (at: string, r: number) => trade(D, r, { at, holdMin: 10 });
    expect(run([win("08:00", 1), win("09:00", -2), win("10:00", 1.5), win("11:00", -1)])).toContain("flip-flop-red");
    expect(run([win("08:00", 1), win("09:00", -2), win("10:00", 2)])).toContain("flip-flop-green");
    expect(run([win("08:00", 1), win("09:00", -2), win("10:00", 0.5)])).not.toContain("flip-flop-red"); // +, −, −: once
    // Ends at +0.05R, within ±0.1R: a breakeven day is neither red nor green (Q46).
    expect(run([win("08:00", 1), win("09:00", -2), win("10:00", 1.05)]).filter((k) => k.startsWith("flip-flop"))).toEqual([]);
    expect(run([win("08:00", 1), win("09:00", -2)])).not.toContain("flip-flop-red");
  });

  it("Gave back peak profit: a peak of 1R or more, half of it given back", () => {
    const at = (t: string, r: number) => trade(D, r, { at: t, holdMin: 10 });
    expect(run([at("08:00", 2), at("09:00", -1)])).toContain("gave-back-peak");
    expect(run([at("08:00", 2), at("09:00", -0.9)])).not.toContain("gave-back-peak");
    expect(run([at("08:00", 0.9), at("09:00", -0.9)])).not.toContain("gave-back-peak");
    // A trade with no R stays out of the R path; the others still count.
    expect(run([at("08:00", 2), trade(D, null, { at: "08:30", holdMin: 10, net: 300 }), at("09:00", -1)])).toContain("gave-back-peak");
  });

  it("High conviction on the day's average lots", () => {
    expect(run([trade(D, 1, { lots: 15 })])).toContain("high-conviction");
    expect(run([trade(D, 1, { lots: 14 })])).not.toContain("high-conviction");
  });

  it("Overconfidence: the next trade after a win sized up by 25%", () => {
    expect(run([trade(D, 1, { at: "08:00", lots: 10 }), trade(D, 0.5, { at: "09:00", lots: 12.5 })])).toContain("overconfidence");
    expect(run([trade(D, 1, { at: "08:00", lots: 10 }), trade(D, 0.5, { at: "09:00", lots: 12 })])).not.toContain("overconfidence");
    expect(run([trade(D, -1, { at: "08:00", lots: 10 }), trade(D, 0.5, { at: "09:00", lots: 13 })])).not.toContain("overconfidence");
    // Opened while the win was still open: it couldn't know it won.
    expect(run([trade(D, 1, { at: "08:00", holdMin: 120, lots: 10 }), trade(D, 0.5, { at: "08:05", lots: 15 })])).not.toContain("overconfidence");
  });

  it("Overtrading at twice your trades per day; else an unusual count", () => {
    expect(run([trade(D, 0.5, { at: "08:00" }), trade(D, 0.5, { at: "09:00" })])).toContain("overtrading");
    expect(run([trade(D, 0.5)])).not.toContain("overtrading");
    const busy = Array.from({ length: 12 }, (_, i) => trade(addDays(D, -(i + 1)), 1)).concat(
      Array.from({ length: 24 }, (_, i) => trade(addDays(D, -((i % 12) + 1)), 1, { at: `1${i % 6}:00` })),
    ); // 3 a day
    const b3 = baselineFor(D, busy)!;
    expect(b3.tradesPerDay).toBe(3);
    expect(keys(dayInsights(D, [trade(D, 1)], b3, { history: busy, dailyStopPct: null }))).toContain("unusual-trade-count");
  });

  it("Patience paid off: a winner held as long as your average winner that reached its planned R", () => {
    expect(run([trade(D, 1.9, { holdMin: 60, plannedR: 1.9, gross: 1950 })])).toContain("patience-paid-off");
    expect(run([trade(D, 1.9, { holdMin: 59, plannedR: 1.9, gross: 1950 })])).not.toContain("patience-paid-off");
    expect(run([trade(D, 1.9, { holdMin: 60, plannedR: 2, gross: 1950 })])).not.toContain("patience-paid-off");
  });

  it("Perfect day comes from Progress", () => {
    expect(run([trade(D, 1)], { perfectDays: new Set([D]) })).toContain("perfect-day");
    expect(run([trade(D, 1)])).not.toContain("perfect-day");
  });

  it("Revenge cycle: a larger trade within 15 minutes of a loss", () => {
    const loss = trade(D, -1, { at: "08:00", holdMin: 10, lots: 10 });
    expect(run([loss, trade(D, 1, { at: "08:25", lots: 11 })])).toContain("revenge-cycle");
    expect(run([loss, trade(D, 1, { at: "08:26", lots: 11 })])).not.toContain("revenge-cycle");
    expect(run([loss, trade(D, 1, { at: "08:20", lots: 10 })])).not.toContain("revenge-cycle");
  });

  it("Tilt session: 3 losses closed within 60 minutes", () => {
    const l = (at: string) => trade(D, -1, { at, holdMin: 5 });
    expect(run([l("08:00"), l("08:30"), l("09:00")])).toContain("tilt-session");
    expect(run([l("08:00"), l("08:30"), l("09:01")])).not.toContain("tilt-session");
  });

  it("Left money on the table below half the MFE, low efficiency below a third", () => {
    expect(run([trade(D, 1, { excursionR: { mae: 0.1, mfe: 2.2 } })])).toContain("left-money-on-table");
    expect(run([trade(D, 1, { excursionR: { mae: 0.1, mfe: 3.5 } })])).toEqual(expect.arrayContaining(["low-efficiency"]));
    expect(run([trade(D, 1, { excursionR: { mae: 0.1, mfe: 3.5 } })])).not.toContain("left-money-on-table");
    expect(run([trade(D, 1, { excursionR: { mae: 0.1, mfe: 2.1 } })])).not.toContain("left-money-on-table");
  });
});

describe("insightsFor", () => {
  it("reads averages from history, never the analysed set, and dedupes the analysed trades into history", () => {
    const h = history(D);
    const long = trade(D, 1, { holdMin: 200 });
    const all = insightsFor([long], { history: h, dailyStopPct: null });
    expect(keys(all)).toContain("exceeded-average-hold");
    expect(insightsFor([long], { history: [...h, long], dailyStopPct: null })).toEqual(all);
    expect(insightsFor([long], { history: [], dailyStopPct: null })).toEqual([]);
  });

  it("finds the previous trade across days for a loss streak", () => {
    const a = trade("2026-11-19", -1, { at: "23:50", holdMin: 5 });
    const b = trade(D, -1, { at: "00:05" });
    expect(keys(insightsFor([b], { history: [a], dailyStopPct: null }))).toContain("loss-streak-short-gap");
  });

  it("a trade carries its own and its day's insights; counts are most frequent first", () => {
    const x = trade(D, 1, { exits: 2 });
    const y = trade(D, 1, { at: "09:00", exits: 2, entries: 2 });
    const all = insightsFor([x, y], { history: [], dailyStopPct: null, perfectDays: new Set([D]) });
    expect(keys(insightsOfTrade(all, x))).toEqual(["scale-out", "perfect-day"]);
    expect(insightCounts(all)[0]).toEqual({ key: "scale-out", count: 2 });
  });

  it("the thresholds are the proposed ones", () => {
    expect(INSIGHT_THRESHOLDS.baselineDays).toBe(60);
    expect(INSIGHT_THRESHOLDS.baselineMinTrades).toBe(10);
  });
});

describe("the Insights filter", () => {
  it("matches a trade carrying any listed insight; a trade with none computed matches nothing", () => {
    const a = trade(D, 1, { insights: ["scale-out", "perfect-day"] });
    const b = trade(D, 1, { insights: [] });
    const c = trade(D, 1);
    expect(filterTrades([a, b, c], { insights: ["perfect-day", "tilt-session"] })).toEqual([a]);
    expect(filterTrades([a, b, c], { insights: [] })).toHaveLength(3);
  });
});
