import { describe, expect, it } from "vitest";
import { backtestStats } from "@/lib/backtest/stats";
import { BACKTEST_TRADES, HASH_V1, HASH_V2, SESSION_MAR } from "./backtest-data";
import { labCohortStats, labSessionStats, labStatsInput } from "./backtest-stats";

/** fixtures.md "Backtest": the Stats tab gives the approved 6A figures through the 6C builder. */
const r2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);

describe("the Stats tab on the lab backtest", () => {
  it("the March session: version 2's figures, discretionary and ungraded trades apart (Q186)", () => {
    const v = labSessionStats("mar");
    expect(v.counts).toEqual({ trades: 15, ruleFollowing: 12, discretionary: 2, notGraded: 1, withoutR: 0 });
    const f = v.figures;
    expect(r2(f.netR)).toBe(5.13);
    expect([f.wins, f.breakevens, f.losses]).toEqual([5, 1, 6]);
    expect(r2(f.winRatePct)).toBe(41.67);
    expect(r2(f.profitFactor)).toBe(1.86);
    expect(r2(f.expectancyR)).toBe(0.43);
    expect(r2(f.maxDrawdownR)).toBe(-2.1);
    expect(Math.round(f.discipline!)).toBe(95);
  });

  it("V1.2 P1: the All logged line counts every trade, graded or not, and adds up from them", () => {
    const v = labSessionStats("mar");
    expect(v.all.trades).toBe(SESSION_MAR.length);
    expect(v.all.netR).toBeCloseTo(SESSION_MAR.reduce((a, t) => a + (t.r ?? 0), 0), 9);
    expect(v.all.wins + v.all.breakevens + v.all.losses).toBe(SESSION_MAR.filter((t) => t.r !== null).length);
  });

  it("the January session: version 1's figures", () => {
    const f = labSessionStats("jan").figures;
    expect([f.trades, r2(f.netR), f.wins, f.breakevens, f.losses]).toEqual([20, 9.95, 9, 2, 9]);
    expect(r2(f.expectancyR)).toBe(0.5);
    expect(Math.round(f.discipline!)).toBe(97);
  });

  it("a cohort's Stats: the current set by default, an earlier one by its hash", () => {
    expect(labCohortStats(undefined).hash).toBe(HASH_V2);
    expect(r2(labCohortStats(undefined).view.figures.netR)).toBe(5.13);
    expect(labCohortStats("not-a-hash").hash).toBe(HASH_V2);
    const v1 = labCohortStats(HASH_V1);
    expect([v1.hash, v1.view.counts.ruleFollowing, r2(v1.view.figures.netR)]).toEqual([HASH_V1, 20, 9.95]);
  });

  it("every bucket section counts each rule-following trade once", () => {
    const v = labSessionStats("mar");
    for (const s of v.sections.filter((x) => ["symbol", "side", "setups", "session", "window", "exit", "weekday", "hold"].includes(x.id))) expect(s.buckets.reduce((a, b) => a + b.trades, 0)).toBe(12);
    expect(v.sections.find((s) => s.id === "session")!.buckets.filter((b) => b.trades).map((b) => b.label)).toEqual(["London", "New York"]);
  });

  it("V1.2 P1: where the edge lives: instruments, long vs short, setups, exits and the instrument × session grid", () => {
    const v = labSessionStats("mar");
    const of = (id: string) => Object.fromEntries(v.sections.find((s) => s.id === id)!.buckets.filter((b) => b.trades).map((b) => [b.label, b.trades]));
    // Rule-following: #1–12 (13 and 14 discretionary, 15 ungraded). USD/CAD every fourth, New York every fifth, short every third.
    expect(of("symbol")).toEqual({ "EUR/USD": 9, "USD/CAD": 3 });
    expect(of("side")).toEqual({ Long: 8, Short: 4 });
    expect(of("setups")).toEqual({ "SLQ London sweep Asia": 6, "SLQ Frankfurt sweep Asia": 4, "SLQ NY sweep London": 2 });
    // Full stops at stop, the 0.08R scratch typed, the −0.6R exit typed (not at entry: it lost more than costs).
    expect(of("exit")).toEqual({ "At target": 4, "At stop": 5, "Own exit price": 3 });
    // Every reason has a row, an empty one too: "At entry · 0" answers "no scratches".
    expect(v.sections.find((s) => s.id === "exit")!.buckets.map((b) => b.label)).toEqual(["At target", "At stop", "At entry", "Own exit price"]);
    // Net R after costs per bucket (fixtures.md "Where the edge lives").
    const r2 = (x: number | null) => (x === null ? null : Math.round(x * 100) / 100);
    const net = (id: string) => Object.fromEntries(v.sections.find((s) => s.id === id)!.buckets.filter((b) => b.trades).map((b) => [b.label, r2(b.net.r)]));
    expect(net("symbol")).toEqual({ "EUR/USD": 4.28, "USD/CAD": 0.85 });
    expect(net("session")).toEqual({ London: 6.1, "New York": -0.97 });
    expect(net("setups")).toEqual({ "SLQ London sweep Asia": 7.4, "SLQ Frankfurt sweep Asia": -1.3, "SLQ NY sweep London": -0.97 });
    expect(net("side")).toEqual({ Long: 6.43, Short: -1.3 });
    expect(net("exit")).toEqual({ "At target": 9.5, "At stop": -5.25, "Own exit price": 0.88 });
    expect(r2(v.grid!.cells["EUR/USD"]!.London!.netR)).toBe(5.25);
    expect(r2(v.grid!.cells["EUR/USD"]!["New York"]!.netR)).toBe(-0.97);
    expect(r2(v.grid!.cells["USD/CAD"]!.London!.netR)).toBe(0.85);
    expect(v.grid!.rows).toEqual(["EUR/USD", "USD/CAD"]);
    expect(v.grid!.columns).toEqual(["London", "New York"]);
    const cells = Object.values(v.grid!.cells).flatMap((r) => Object.values(r));
    expect(cells.reduce((a, c) => a + c.trades, 0)).toBe(12);
    expect(cells.reduce((a, c) => a + c.netR, 0)).toBeCloseTo(v.figures.netR, 10);
  });

  it("V1.2 P2: streaks and likely ranges (fixtures.md, by hand)", () => {
    const f = labSessionStats("mar").figures;
    // W L L W BE L W L W L W L: the breakeven neither extends nor breaks a run.
    expect([f.longestWins, f.longestLosses]).toEqual([1, 2]);
    const r2 = (x: number) => Math.round(x * 100) / 100;
    // Wilson, 5 wins of 12 with a result: 19.3–68.0%.
    expect([Math.round(f.winRange!.lo * 10) / 10, Math.round(f.winRange!.hi * 10) / 10]).toEqual([19.3, 68]);
    // Mean +0.4275R, sample sd 1.6213R: ± t(11) 2.201 × 1.6213 ÷ √12.
    expect([r2(f.expectancyRange!.lo), r2(f.expectancyRange!.hi)]).toEqual([-0.6, 1.46]);
  });

  it("no likely range under 10 trades with R", () => {
    const may = labSessionStats("may").figures;
    expect(may.withR).toBeLessThan(10);
    expect([may.winRange, may.expectancyRange]).toEqual([null, null]);
  });

  it("a set on one instrument and one session has no grid (it would repeat a section)", () => {
    expect(labSessionStats("jan").grid).toBeNull();
  });

  it("Models and rules: SLQ's Discipline and rules from the snapshots; the archived rule marked (Q-D)", () => {
    const [m] = labSessionStats("mar").models;
    expect(m!.name).toBe("SLQ");
    expect(m!.trades).toBe(12);
    expect(Math.round(m!.discipline!)).toBe(95);
    const fvg = m!.rules.find((r) => r.id === "slq.s3.entry-fvg-ob")!;
    expect([fvg.kept, fvg.missed]).toEqual([10, 2]);
    const jan = labSessionStats("jan").models[0]!;
    expect(jan.rules.find((r) => r.id === "slq.s4.limit-order")!.retired).toBe(true);
  });

  it("a session on one rule set says so; every lab trade together pools two sets (rules-auditor, 3 Dec)", () => {
    expect(labSessionStats("mar").ruleSets).toBe(1);
    expect(backtestStats(labStatsInput(BACKTEST_TRADES)).ruleSets).toBe(2);
  });

  it("the curve: one point per rule-following trade with R, ending at the net", () => {
    const v = labSessionStats("mar");
    expect(v.curve.length).toBe(12);
    expect(r2(v.curve.at(-1)!.cumR)).toBe(5.13);
    expect(r2(Math.min(...v.curve.map((p) => p.drawdownR)))).toBe(-2.1);
  });

  it("no trade with R: net R and the deepest fall are flagged by withR 0, never shown as 0R", () => {
    const input = labStatsInput(SESSION_MAR);
    const v = backtestStats({ ...input, trades: input.trades.map((t) => ({ ...t, r: null })) });
    expect([v.figures.trades, v.figures.withR, v.curve.length]).toEqual([12, 0, 0]);
  });

  it("a trade with no R counts apart from every R figure, never 0R", () => {
    const input = labStatsInput(SESSION_MAR);
    const trades = input.trades.map((t, i) => (i === 0 ? { ...t, r: null } : t));
    const v = backtestStats({ ...input, trades });
    expect(v.counts.withoutR).toBe(1);
    expect(v.figures.trades).toBe(12);
    expect(r2(v.figures.netR)).toBe(r2(5.13 - 1.9));
  });
});
