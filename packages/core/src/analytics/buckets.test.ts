import { describe, expect, it } from "vitest";
import {
  bucketBy,
  dayTimeBuckets,
  daysPastStop,
  holdBandOf,
  psychologyBuckets,
  quartileBuckets,
  rBandOf,
  riskAdherence,
  scoreBandOf,
  slotOf,
  symbolBuckets,
  winsVsLosses,
} from "./buckets";
import { weekdayOf } from "./dates";
import type { AnalyticsTrade } from "./trade";

/** A closed trade on `day`, opened at `hh:mm` and held `holdMin` minutes, with a $1,000 risk. */
function trade(day: string, r: number | null, extra: Partial<AnalyticsTrade> & { at?: string; holdMin?: number } = {}): AnalyticsTrade {
  const { at = "08:10", holdMin = 30, ...rest } = extra;
  const [h, m] = at.split(":").map(Number) as [number, number];
  const openedAt = new Date(`${day}T${at}:00Z`);
  const net = rest.net ?? (r ?? 0.5) * 1000;
  return {
    id: `${day}-${at}-${r}-${Math.random()}`,
    r,
    risk: r === null ? null : 1000,
    net,
    gross: net + 50,
    commission: 50,
    swap: 0,
    lots: 10,
    pips: net / 100,
    direction: "long",
    openedAt,
    closedAt: new Date(openedAt.getTime() + holdMin * 60_000),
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
    ...rest,
  };
}

describe("bucketBy", () => {
  it("keeps def order, drops empty buckets unless always, and puts unplaced trades in the none bucket", () => {
    const t = [trade("2026-11-02", 1), trade("2026-11-02", -1), trade("2026-11-03", null)];
    const b = bucketBy(t, [{ key: "a", label: "A", always: true }, { key: "x", label: "X" }, { key: "b", label: "B" }], (x) => (x.r === null ? null : x.r > 0 ? "b" : "a"), { noneLabel: "No R" });
    expect(b.map((x) => [x.label, x.trades])).toEqual([["A", 1], ["B", 1], ["No R", 1]]);
    expect(b[2]!.none).toBe(true);
  });

  it("a bucket of only no-R trades has no R figures (never 0R) but keeps its money", () => {
    const [b] = bucketBy([trade("2026-11-02", null, { net: -200 })], [{ key: "k", label: "K" }], () => "k");
    expect(b!.withR).toBe(0);
    expect(b!.avgR).toBeNull();
    expect(b!.winRatePct).toBeNull();
    expect(b!.net.money).toBe(-200);
  });
});

describe("Day & Time", () => {
  it("weekday shows Mon–Fri always and the weekend only when traded, by close day (Q126)", () => {
    const d = dayTimeBuckets([trade("2026-11-02", 1), trade("2026-11-07", 1)]);
    expect(d.weekday.map((b) => b.label)).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
    expect(d.weekday[1]!.trades).toBe(0);
  });

  it("slots use the open time; an edge belongs to the next slot", () => {
    expect(slotOf(trade("2026-11-02", 1, { at: "08:29" }), 30)).toBe("08:00");
    expect(slotOf(trade("2026-11-02", 1, { at: "08:30" }), 30)).toBe("08:30");
    expect(slotOf(trade("2026-11-02", 1, { at: "08:14" }), 15)).toBe("08:00");
    expect(slotOf(trade("2026-11-02", 1, { at: "08:59" }), 5)).toBe("08:55");
    const d = dayTimeBuckets([trade("2026-11-02", 1, { at: "23:45" })]);
    expect(d.slot30[0]!.label).toBe("23:30–00:00");
    expect(d.hour[0]!.label).toBe("23:00–00:00");
  });

  it("months and Monday weeks are labelled and ordered", () => {
    const d = dayTimeBuckets([trade("2026-12-01", 1), trade("2026-11-30", 1), trade("2026-11-04", 1)]);
    expect(d.month.map((b) => b.label)).toEqual(["November 2026", "December 2026"]);
    expect(d.week.map((b) => [b.label, b.trades])).toEqual([["Week of 2 Nov", 1], ["Week of 30 Nov", 2]]);
  });

  it("hold bands: an edge belongs to the longer band", () => {
    expect(holdBandOf(4.99)).toBe("lt5");
    expect(holdBandOf(5)).toBe("5-15");
    expect(holdBandOf(60)).toBe("1-2h");
    expect(holdBandOf(240)).toBe("gt4h");
  });
});

describe("Symbols", () => {
  it("most traded first, ties by net R", () => {
    const s = symbolBuckets([trade("2026-11-02", 1, { symbol: "USD/CAD" }), trade("2026-11-02", 2), trade("2026-11-03", -1)]);
    expect(s.map((b) => [b.label, b.trades])).toEqual([["EUR/USD", 2], ["USD/CAD", 1]]);
  });
});

describe("Risk", () => {
  it("R bands: edges and the trade's own breakeven", () => {
    expect(rBandOf(-2)).toBe("le-2");
    expect(rBandOf(-1.99)).toBe("-2to-1");
    expect(rBandOf(-1)).toBe("-2to-1");
    expect(rBandOf(-0.11)).toBe("-1tobe");
    expect(rBandOf(-0.1)).toBe("be");
    expect(rBandOf(0.1)).toBe("be");
    expect(rBandOf(0.11)).toBe("beto1");
    expect(rBandOf(1)).toBe("1to2");
    expect(rBandOf(3)).toBe("ge3");
    expect(rBandOf(0.15, 0.2)).toBe("be");
    expect(rBandOf(null)).toBeNull();
  });

  it("quartiles keep equal values together and drop empty bands", () => {
    const lots = [1, 1, 1, 1, 2, 4];
    const b = quartileBuckets(lots.map((l) => trade("2026-11-02", 1, { lots: l })), (t) => t.lots, (v) => `${v} lots`);
    expect(b.map((x) => [x.label, x.trades])).toEqual([["1 lots", 4], ["2 lots", 1], ["4 lots", 1]]);
    expect(quartileBuckets([] as AnalyticsTrade[], (t) => t.lots, String)).toEqual([]);
  });

  it("risk cap: exactly on the cap is within it; unknown risk or cap is unchecked (Q120)", () => {
    const t = [trade("2026-11-02", 1, { id: "on" }), trade("2026-11-02", 1, { id: "over" }), trade("2026-11-02", 1, { id: "unk" })];
    const a = riskAdherence(t, (x) => (x.id === "on" ? { riskPct: 1, capPct: 1 } : x.id === "over" ? { riskPct: 1.01, capPct: 1 } : { riskPct: null, capPct: 1 }));
    expect(a.checked).toBe(2);
    expect(a.above!.trades).toBe(1);
    expect(a.within!.trades).toBe(1);
    expect(a.unchecked).toBe(1);
  });

  it("daily stop: exactly −2.00% is within it (Q64); no stop set decides nothing", () => {
    const days = [{ day: "a", pct: -2 }, { day: "b", pct: -2.01 }, { day: "c", pct: 0 }];
    expect(daysPastStop(days, 2)!.past.map((d) => d.day)).toEqual(["b"]);
    expect(daysPastStop(days, null)).toBeNull();
  });
});

describe("Wins vs Losses", () => {
  it("splits by result on each trade's breakeven; no-R trades on no side", () => {
    const t = [
      trade("2026-11-02", 2, { holdMin: 60, session: "new york", tags: [{ category: "m", value: "early entry" }] }),
      trade("2026-11-03", 1, { holdMin: 20 }),
      trade("2026-11-04", -1, { holdMin: 90, tags: [{ category: "m", value: "early entry" }, { category: "m", value: "market chased" }] }),
      trade("2026-11-05", 0.05),
      trade("2026-11-06", null),
    ];
    const w = winsVsLosses(t, { mistakesCategory: "m" });
    expect(w.win.trades.length).toBe(2);
    expect(w.win.avg!.r).toBe(1.5);
    expect(w.win.avgHoldMin).toBe(40);
    expect(w.win.bySession).toEqual([{ label: "london", trades: 1, pct: 50 }, { label: "new york", trades: 1, pct: 50 }]);
    expect(w.loss.topMistakes.map((s) => s.label)).toEqual(["early entry", "market chased"]);
    expect(w.breakeven.trades.length).toBe(1);
    expect(w.noR).toBe(1);
  });

  it("an empty side has no averages", () => {
    const w = winsVsLosses([trade("2026-11-02", 1)]);
    expect(w.loss.avg).toBeNull();
    expect(w.loss.avgHoldMin).toBeNull();
  });
});

describe("Mood & psychology", () => {
  it("score bands and Not recorded", () => {
    expect(scoreBandOf(3)).toBe("low");
    expect(scoreBandOf(4)).toBe("mid");
    expect(scoreBandOf(7)).toBe("high");
    expect(scoreBandOf(null)).toBeNull();
    expect(scoreBandOf(11)).toBeNull();
    const t = [trade("2026-11-02", 1, { id: "a" }), trade("2026-11-03", -1, { id: "b" })];
    const p = psychologyBuckets(t, (x) => (x.id === "a" ? { mood: 8, sleep: null, confidence: 5, emotion: "Calm" } : { mood: null, sleep: null, confidence: null, emotion: "Nope" }));
    expect(p.mood.map((b) => [b.label, b.trades])).toEqual([["7–10", 1], ["Not recorded", 1]]);
    expect(p.emotion.map((b) => b.label)).toEqual(["Calm", "Not recorded"]);
    expect(p.recorded).toBe(1);
  });
});
