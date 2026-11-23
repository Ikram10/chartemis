import { describe, expect, it } from "vitest";
import { roundTo } from "@/lib/format";
import { FIXTURE_SUMMARY, FIXTURE_TRADES } from "./fixtures";
import { compareGroups, filterRows, recapById, recaps, tagReport, yearCalendar } from "./reports-data";
import { tradingDays } from "./trades-data";

const r2 = (x: number) => roundTo(x, 2);
const r = (day: string) => FIXTURE_TRADES.find((t) => t.day === day)!.r;

describe("Compare (sample: EUR/USD vs USD/CAD, Ikram 19 Nov 2026)", () => {
  const [a, b] = compareGroups();

  it("the two groups add up to the month", () => {
    expect(a.stats.trades + b.stats.trades).toBe(FIXTURE_SUMMARY.trades);
    expect(r2(a.stats.net.r + b.stats.net.r)).toBe(FIXTURE_SUMMARY.netR);
  });

  it("each side by hand: USD/CAD is 2, 6, 12 and 17 Nov", () => {
    expect(b.rows.map((x) => x.fixture.day)).toEqual(["2 Nov", "6 Nov", "12 Nov", "17 Nov"]);
    expect(b.stats.net.r).toBeCloseTo(r("2 Nov") + r("6 Nov") + r("12 Nov") + r("17 Nov"), 12);
    expect(b.cumulative.at(-1)!.cum.r).toBeCloseTo(b.stats.net.r, 12);
    expect(a.stats.trades).toBe(8);
  });

  it("the group drawdown is the deepest fall of its own cumulative net R, with no balance", () => {
    // EUR/USD cumulative: 3 Nov −1.06, 5 Nov +2.89 (peak), 9 Nov, 11 Nov, 13 Nov, 16 Nov, 18 Nov … trough after 18 Nov.
    const eur = ["3 Nov", "5 Nov", "9 Nov", "11 Nov", "13 Nov", "16 Nov", "18 Nov", "19 Nov"].map(r);
    let cum = 0, peak = 0, worst = 0;
    for (const x of eur) { cum += x; peak = Math.max(peak, cum); worst = Math.min(worst, cum - peak); }
    expect(a.deepestFallR).toBeCloseTo(worst, 12);
    expect(b.deepestFallR).toBeLessThanOrEqual(0);
  });

  it("filters combine: side, result and dates", () => {
    expect(filterRows({ side: "Short", result: "loss" }).map((x) => x.fixture.day)).toEqual(["3 Nov", "9 Nov"]);
    expect(filterRows({ from: 16, to: 20 })).toHaveLength(4);
    expect(filterRows({ tags: ["setups:pro trend"] }).map((x) => x.fixture.day)).toEqual(["3 Nov", "11 Nov", "19 Nov"]);
  });
});

describe("Year calendar", () => {
  const year = yearCalendar(2026);

  it("November marks exactly the 12 trading days with their day result; every other month is blank", () => {
    const nov = year.find((m) => m.month === 11)!;
    const traded = nov.weeks.flat().filter((c) => c && c.trades > 0);
    expect(traded.map((c) => c!.dayOfMonth)).toEqual([...tradingDays()].reverse().map((d) => d.dayOfMonth));
    expect(traded.filter((c) => c!.result === "breakeven").map((c) => c!.dayOfMonth)).toEqual([6, 11, 13]);
    for (const m of year.filter((x) => x.month !== 11)) expect(m.weeks.flat().some((c) => c && c.trades > 0)).toBe(false);
  });

  it("weeks start on Monday: 1 Nov 2026 is a Sunday, so it sits in the seventh column", () => {
    const nov = year.find((m) => m.month === 11)!;
    expect(nov.weeks[0]!.findIndex((c) => c?.dayOfMonth === 1)).toBe(6);
  });
});

describe("Recaps (due at Thu 19 Nov 2026)", () => {
  it("lists the November sample and the two weekly recaps that are due", () => {
    expect(recaps().map((x) => [x.id, x.sample])).toEqual([
      ["month-2026-11", true],
      ["week-2026-11-09", false],
      ["week-2026-11-02", false],
    ]);
  });

  it("week of 9 Nov: net +3.03R, 4 trades, Discipline 95; no mistake cost R that week", () => {
    const w = recapById("week-2026-11-09")!;
    expect(r2(w.stats.net.r)).toBe(3.03);
    expect(w.stats.trades).toBe(4);
    expect(Math.round(w.discipline.score!)).toBe(95);
    // Clean reviewed trades 9 and 13 Nov average −0.555R; both mistakes (11 and 12 Nov) did better, so no fix-first line.
    expect(w.fixFirst).toMatchObject({ kind: "none", cleanTrades: 2 });
    expect(w.fixFirst.kind === "none" && w.fixFirst.outperformed.map((m) => m.value).sort()).toEqual(["entry can be refined", "premature breakeven"]);
  });

  it("week of 2 Nov: fix first = market chased, cost against that week's clean trades", () => {
    const w = recapById("week-2026-11-02")!;
    const clean = (r("5 Nov") + r("6 Nov")) / 2;
    expect(w.fixFirst).toMatchObject({ kind: "cost", value: "market chased", trades: 1, cleanTrades: 2 });
    expect(w.fixFirst.kind === "cost" && w.fixFirst.costR).toBeCloseTo(r("3 Nov") - clean, 12);
  });

  it("November sample: rule breaks 2, costing −2.11R (fixtures.md); by model matches the Derived line", () => {
    const m = recapById("month-2026-11")!;
    expect(m.ruleBreaks.trades).toHaveLength(FIXTURE_SUMMARY.ruleBreaks);
    expect(r2(m.ruleBreaks.netR)).toBe(FIXTURE_SUMMARY.ruleBreakCostR);
    const tsmc = m.byModel.find((g) => g.name === "Traditional SMC")!;
    expect([tsmc.trades, r2(tsmc.avgR * tsmc.trades)]).toEqual([4, 12.01]);
    expect(m.fixFirst).toMatchObject({ kind: "cost", value: "market chased" });
    expect(m.to).toBe(19);
    expect(m.recurringMistakes).toEqual([]);
  });
});

describe("Fix this first with no baseline", () => {
  it("a set with mistakes but no clean reviewed trade has no cost to measure", () => {
    const rep = tagReport("mistakes", filterRows({ from: 3, to: 3 }))!;
    expect(rep.cleanTrades).toBe(0);
    expect(rep.cleanAvgR).toBeUndefined();
    expect(rep.rows.every((x) => x.costR === undefined)).toBe(true);
  });
});
