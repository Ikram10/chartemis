import { describe, expect, it } from "vitest";
import { weekdayOf } from "../dates";
import type { AnalyticsTrade } from "../trade";
import { matchSequence } from "./custom-stats";
import { pivot } from "./pivot";
import { whatIf } from "./what-if";

let seq = 0;
type T = AnalyticsTrade & { accountId: string };
/** A long on `day` opened at `at`, $1,000 risk, $50 costs (0.05R), gross R = r + 0.05. */
function trade(day: string, r: number | null, o: Partial<T> & { at?: string } = {}): T {
  const { at = "08:00", ...rest } = o;
  const [h, m] = at.split(":").map(Number) as [number, number];
  const openedAt = new Date(`${day}T${at}:00Z`);
  const net = (r ?? 0.5) * 1000;
  return {
    id: `t${++seq}`,
    r,
    risk: r === null ? null : 1000,
    net,
    gross: net + 50,
    commission: 50,
    swap: 0,
    lots: 1,
    pips: 10,
    direction: "long",
    openedAt,
    closedAt: new Date(openedAt.getTime() + 30 * 60_000),
    symbol: "EUR/USD",
    day,
    opened: { day, weekday: weekdayOf(day), hour: h, minute: m },
    model: "slq",
    discretionary: false,
    session: "london",
    window: "8 - 9am",
    tags: [],
    graded: true,
    ruleBreak: false,
    hardRuleMissed: false,
    aPlus: false,
    accountId: "a",
    ...rest,
  };
}

const D = "2026-11-20";

describe("whatIf", () => {
  it("caps a trade that closed past the target, keeping its costs", () => {
    const w = whatIf([trade(D, 2.95)], { targetR: 2 });
    expect(w.trades[0]!.r).toBeCloseTo(1.95);
    expect(w.trades[0]!.net).toBeCloseTo(1950);
    expect(w.changed).toEqual({ capped: 1, raised: 0 });
    expect(w.real.net.r).toBeCloseTo(2.95);
    expect(w.hypothetical.net.r).toBeCloseTo(1.95);
  });

  it("raises a trade only when a typed MFE reached the target; otherwise leaves it and counts it", () => {
    const a = trade(D, 0.95);
    const b = trade(D, 0.95);
    const w = whatIf([a, b], { targetR: 2 }, { mfeR: (t) => (t === a ? 2.2 : 1.5) });
    expect(w.trades.map((t) => Math.round(t.r! * 100) / 100)).toEqual([1.95, 0.95]);
    expect(w.changed.raised).toBe(1);
    expect(w.unchanged.noEvidence).toBe(1);
  });

  it("a trade that closed exactly at the target stays the same and is counted as at the target", () => {
    const w = whatIf([trade(D, 1.95)], { targetR: 2 });
    expect(w.trades[0]!.r).toBeCloseTo(1.95);
    expect(w.changed.capped).toBe(0);
    expect(w.atTarget).toBe(1);
  });

  it("decides 'reached' on prices when given: a USD/CAD exit at 2R whose money reads 1.997R counts", () => {
    const t = { ...trade(D, 1.947), gross: 1997 }; // gross R 1.997 (exit-rate conversion)
    expect(whatIf([t], { targetR: 2 }).unchanged.noEvidence).toBe(1); // money alone misses it
    const w = whatIf([t], { targetR: 2 }, { exitR: () => 2 });
    expect(w.atTarget).toBe(1);
    expect(whatIf([t], { targetR: 1.5 }, { exitR: () => 2 }).changed.capped).toBe(1);
  });

  it("leaves no-R trades as they were, counted", () => {
    const w = whatIf([trade(D, null)], { targetR: 2 });
    expect(w.unchanged.noR).toBe(1);
    expect(w.hypothetical.trades).toBe(1);
  });

  it("skips models, no-model trades and discretionary trades as asked", () => {
    const list = [trade(D, 1), trade(D, 1, { model: "smc" }), trade(D, 1, { model: null }), trade(D, 1, { discretionary: true, model: "smc" })];
    expect(whatIf(list, { skipModels: ["slq", null] }).leftOut.model).toBe(2);
    expect(whatIf(list, { skipDiscretionary: true }).hypothetical.trades).toBe(3);
  });

  it("the cut-off leaves out trades opened at or after it", () => {
    const list = [trade(D, 1, { at: "12:59" }), trade(D, 1, { at: "13:00" }), trade(D, 1, { at: "14:10" })];
    const w = whatIf(list, { cutoff: "13:00" });
    expect(w.leftOut.cutoff).toBe(2);
    expect(w.hypothetical.trades).toBe(1);
    expect(whatIf(list, { cutoff: "25:00" }).leftOut.cutoff).toBe(0); // not a time: no cut-off
  });
});

describe("pivot", () => {
  it("groups by row and column with totals; a tag dimension counts a trade in each of its tags", () => {
    const list = [
      trade(D, 1, { symbol: "EUR/USD", tags: [{ category: "m", value: "a" }, { category: "m", value: "b" }] }),
      trade(D, -1, { symbol: "USD/CAD", direction: "short" }),
      trade(D, 2, { symbol: "EUR/USD" }),
    ];
    const g = pivot(list, { kind: "symbol" }, { kind: "side" }, "netR");
    expect(g.rows).toEqual(["EUR/USD", "USD/CAD"]);
    expect(g.cols).toEqual(["Long", "Short"]);
    expect(g.cells[0]![0]).toEqual({ trades: 2, value: 3 });
    expect(g.cells[1]![0]).toEqual({ trades: 0, value: null });
    expect(g.total).toEqual({ trades: 3, value: 2 });
    const t = pivot(list, { kind: "tag", category: "m" }, { kind: "result" }, "trades");
    expect(t.rows).toEqual(["a", "b", "None"]);
    expect(t.rowTotals.map((c) => c.trades)).toEqual([1, 1, 2]);
  });

  it("weekdays in week order; no-R trades are counted but leave net R null", () => {
    const g = pivot([trade("2026-11-20", null), trade("2026-11-16", 1)], { kind: "weekday" }, { kind: "side" }, "netR");
    expect(g.rows).toEqual(["Monday", "Friday"]);
    expect(g.cells[1]![0]).toEqual({ trades: 1, value: null });
  });
});

describe("matchSequence", () => {
  const day = (d: string, at: string, r: number | null, o: Partial<T> = {}) => trade(d, r, { at, accountId: "a", ...o });

  it("after N consecutive losses: breakevens and no-R trades don't break the run", () => {
    const list = [day(D, "08:00", -1), day(D, "09:00", 0.05), day(D, "10:00", -1), day(D, "11:00", null), day(D, "12:00", 1), day(D, "13:00", 1)];
    const m = matchSequence(list, { kind: "after-losses", n: 2 });
    expect(m.matching.map((t) => t.opened.hour)).toEqual([11, 12]);
    expect(m.rest).toHaveLength(4);
  });

  it("only results known by the trade's open count: a trade opened while a loser was still open is not after a loss", () => {
    const loser = trade(D, -1, { at: "08:00", accountId: "a" }); // closes 08:30
    const overlapping = trade(D, 0.05, { at: "08:10", accountId: "a" }); // a breakeven: the run of one loss stands
    const after = trade(D, 1, { at: "09:00", accountId: "a" });
    expect(matchSequence([loser, overlapping, after], { kind: "after-losses", n: 1 }).matching).toEqual([after]);
    expect(matchSequence([loser, overlapping, after], { kind: "after-loss-same-day" }).matching).toEqual([after]);
  });

  it("after N wins, per account", () => {
    const list = [day(D, "08:00", 1, { accountId: "a" }), day(D, "09:00", 1, { accountId: "b" }), day(D, "10:00", 1, { accountId: "a" })];
    expect(matchSequence(list, { kind: "after-wins", n: 1 }).matching.map((t) => t.opened.hour)).toEqual([10]);
  });

  it("same day after a loss; Nth of the day; after a rule break", () => {
    const list = [day(D, "08:00", -1, { ruleBreak: true }), day(D, "09:00", 1), day("2026-11-21", "08:00", 1)];
    expect(matchSequence(list, { kind: "after-loss-same-day" }).matching.map((t) => t.opened.hour)).toEqual([9]);
    expect(matchSequence(list, { kind: "nth-of-day", n: 2 }).matching.map((t) => t.opened.hour)).toEqual([9]);
    expect(matchSequence(list, { kind: "after-rule-break" }).matching.map((t) => t.opened.hour)).toEqual([9]);
  });
});
