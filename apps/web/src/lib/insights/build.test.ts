import { describe, expect, it } from "vitest";
import { weekdayOf, type AnalyticsTrade } from "@chartemis/core";
import { LAB_INSIGHTS } from "@/lab/insights-data";
import { LAB_LIVE_INSIGHTS } from "@/lab/insights-live";
import { buildInsights, insightFillsOf, insightsByDay, withInsightKeys } from "./build";

const shape = (xs: readonly { key: string; day: string; tradeId: string | null; facts: object }[]) => xs.map((i) => [i.key, i.day, i.tradeId, i.facts]);

function trade(id: string, day: string, at: string, r: number, lots = 1): AnalyticsTrade {
  const openedAt = new Date(`${day}T${at}:00Z`);
  return {
    id,
    r,
    risk: 1000,
    net: r * 1000,
    gross: r * 1000 + 10,
    commission: 10,
    swap: 0,
    lots,
    pips: 0,
    direction: "long",
    openedAt,
    closedAt: new Date(openedAt.getTime() + 20 * 60_000),
    symbol: "EUR/USD",
    day,
    opened: { day, weekday: weekdayOf(day), hour: 8, minute: 0 },
    model: null,
    discretionary: false,
    session: null,
    window: null,
    tags: [],
    graded: false,
    ruleBreak: false,
    hardRuleMissed: false,
    aPlus: false,
  };
}

describe("live insights path (5E-ii)", () => {
  it("gives the approved lab insights on the fixture month, from stored legs", () => {
    expect(shape(LAB_LIVE_INSIGHTS)).toEqual(shape(LAB_INSIGHTS));
  });

  it("keeps each entry leg, so two entries read as Added to the position", () => {
    const t = trade("a", "2026-11-20", "08:00", 1, 2);
    const legs = [
      { side: "buy", at: "2026-11-20T08:00:00Z", price: 1.1, lots: 1, sort: 0 },
      { side: "buy", at: "2026-11-20T08:05:00Z", price: 1.1, lots: 1, sort: 1 },
      { side: "sell", at: "2026-11-20T08:20:00Z", price: 1.105, lots: 2, sort: 2 },
    ];
    expect(insightFillsOf(t, legs).map((f) => f.side)).toEqual(["entry", "entry", "exit"]);
    expect(buildInsights({ history: [t], trades: [t], legs: new Map([["a", legs]]), dailyStopPct: null }).map((i) => i.key)).toEqual(["scale-in"]);
  });

  it("an add after a partial close keeps every leg (both insights), the gross split by lots", () => {
    const t = trade("a", "2026-11-20", "08:00", 1, 2);
    const legs = [
      { side: "buy", at: "2026-11-20T08:00:00Z", price: 1.1, lots: 1, sort: 0 },
      { side: "sell", at: "2026-11-20T08:05:00Z", price: 1.102, lots: 1, sort: 1 },
      { side: "buy", at: "2026-11-20T08:10:00Z", price: 1.101, lots: 1, sort: 2 },
      { side: "sell", at: "2026-11-20T08:20:00Z", price: 1.105, lots: 1, sort: 3 },
    ];
    const fills = insightFillsOf(t, legs);
    expect(fills.map((f) => [f.side, f.gross])).toEqual([
      ["entry", null],
      ["entry", null],
      ["exit", 505],
      ["exit", 505],
    ]);
    expect(buildInsights({ history: [t], trades: [t], legs: new Map([["a", legs]]), dailyStopPct: null }).map((i) => i.key)).toEqual(["scale-in", "scale-out"]);
  });

  it("counts a trade whole (one entry, one exit) when its legs can't be read", () => {
    const t = trade("a", "2026-11-20", "08:00", 1);
    expect(insightFillsOf(t, undefined).map((f) => [f.side, f.gross])).toEqual([
      ["entry", null],
      ["exit", 1010],
    ]);
    expect(buildInsights({ history: [t], trades: [t], legs: null, dailyStopPct: null })).toEqual([]);
  });

  it("averages read the whole history, never only the trades asked about", () => {
    const history = Array.from({ length: 10 }, (_, i) => trade(`h${i}`, `2026-11-${String(i + 1).padStart(2, "0")}`, "08:00", 1, 1));
    const big = trade("big", "2026-11-20", "08:00", 1, 3);
    expect(buildInsights({ history: [...history, big], trades: [big], legs: null, dailyStopPct: null }).map((i) => i.key)).toEqual(["unusual-volume", "high-conviction"]);
    expect(buildInsights({ history: [big], trades: [big], legs: null, dailyStopPct: null })).toEqual([]);
  });

  it("Near your daily stop reads the balance before the day's first entry", () => {
    const t = { ...trade("a", "2026-11-20", "08:00", -1.6), net: -1600, gross: -1590 };
    const keys = (balance: number) => buildInsights({ history: [t], trades: [t], legs: null, dailyStopPct: -2, balanceBefore: () => balance }).map((i) => i.key);
    expect(keys(100_000)).toContain("deep-in-drawdown");
    expect(keys(200_000)).not.toContain("deep-in-drawdown");
  });

  it("tags each trade with its own and its day's insight keys, and groups by day with the day's first", () => {
    const a = trade("a", "2026-11-20", "08:00", 1);
    const b = trade("b", "2026-11-21", "08:00", 1);
    const insights = [
      { key: "scale-out" as const, level: "trade" as const, tone: "info" as const, day: "2026-11-20", tradeId: "a", facts: {} },
      { key: "perfect-day" as const, level: "day" as const, tone: "positive" as const, day: "2026-11-20", tradeId: null, facts: {} },
    ];
    expect(withInsightKeys([a, b], insights).map((t) => t.insights)).toEqual([["scale-out", "perfect-day"], []]);
    expect(insightsByDay(insights)["2026-11-20"]!.map((i) => i.key)).toEqual(["perfect-day", "scale-out"]);
  });
});
