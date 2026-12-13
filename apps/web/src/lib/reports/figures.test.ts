import { weekdayOf, type AnalyticsTrade, type GradeSnapshot } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { costlyRules } from "@/lib/dashboard/rule-cost";
import { reportsFigures, tagReportFigures } from "./figures";
import { modelsReport } from "./models";

function trade(day: string, r: number | null, extra: Partial<AnalyticsTrade> = {}): AnalyticsTrade {
  const net = extra.net ?? (r ?? 0.5) * 1000;
  const at = new Date(`${day}T09:00:00Z`);
  return {
    id: `${day}-${r}-${extra.model ?? "m"}`,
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
    model: "m1",
    discretionary: false,
    session: "London",
    window: null,
    tags: [],
    graded: false,
    ruleBreak: false,
    hardRuleMissed: false,
    aPlus: false,
    ...extra,
  };
}

describe("reportsFigures boundaries (5C)", () => {
  it("no trades: every figure is empty, never 0", () => {
    const f = reportsFigures({ trades: [], openingBalance: 100_000, breakevenR: 0.1 });
    expect([f.stats.winRatePct, f.stats.profitFactor, f.stats.avgTrade, f.stats.largestWin, f.days.bestDay, f.drawdown, f.headline]).toEqual([null, null, null, null, null, null, null]);
    expect(f.stats.net.r).toBeNull();
  });

  it("only no-R trades: R is null everywhere, money still counts", () => {
    const f = reportsFigures({ trades: [trade("2026-11-02", null), trade("2026-11-03", null)], openingBalance: 100_000, breakevenR: 0.1 });
    expect(f.stats.net.r).toBeNull();
    expect(f.stats.net.usd).toBe(1000);
    expect(f.series.day.every((p) => p.net.r === null && p.cumulative.r === null)).toBe(true);
    expect(f.daily.map((d) => d.net.r)).toEqual([null, null]);
    expect(f.drawdown?.max.r ?? null).toBeNull();
  });

  it("no money base (mixed currencies, an unread ledger): no drawdown, no daily drawdown", () => {
    const f = reportsFigures({ trades: [trade("2026-11-02", -1)], openingBalance: null, dayStartBalance: () => 100_000, breakevenR: 0.1 });
    expect([f.drawdown, f.dailyDrawdown]).toEqual([null, null]);
  });

  it("PF leaves breakevens out (Q7); breakeven at exactly ±0.1R", () => {
    const f = reportsFigures({ trades: [trade("2026-11-02", 2), trade("2026-11-03", -0.1), trade("2026-11-04", -1)], openingBalance: 100_000, breakevenR: 0.1 });
    expect([f.stats.wins, f.stats.breakevens, f.stats.losses]).toEqual([1, 1, 1]);
    expect(f.stats.profitFactor).toBe(2);
  });

  it("a reset inside the period restarts the drawdown from the ledger's balance then", () => {
    const t = [trade("2026-11-02", -2), trade("2026-11-05", 1), trade("2026-11-06", -0.5)];
    const f = reportsFigures({ trades: t, openingBalance: 100_000, drawdownFrom: { at: new Date("2026-11-04T00:00:00Z"), opening: 100_000 }, breakevenR: 0.1 });
    expect(f.drawdown!.max.usd).toBe(-500);
  });

  it("keeps each overlapping mistake's net separate from the comparison and excludes missing R", () => {
    const spec = { id: "mistakes", label: "Mistakes", mistakes: true };
    const tags = (...names: string[]) => names.map((value) => ({ category: spec.id, value }));
    const tagged = [
      trade("2026-11-02", -1.064, { graded: true, tags: tags("a", "b") }),
      trade("2026-11-03", 0.25, { graded: true, tags: tags("b") }),
      trade("2026-11-04", null, { graded: true, tags: tags("a", "c") }),
    ];
    const withoutClean = tagReportFigures([...tagged, trade("2026-11-05", null, { graded: true })], spec, 0.1);
    expect(withoutClean.cleanAvgR).toBeUndefined();
    expect(withoutClean.rows.every((row) => row.costR === undefined)).toBe(true);
    expect(withoutClean.rows.find((row) => row.value === "a")?.net.r).toBe(-1.064);

    const report = tagReportFigures([...tagged, trade("2026-11-06", 0.944, { graded: true })], spec, 0.1);
    expect(report.cleanTrades).toBe(1);
    expect(report.cleanAvgR).toBe(0.944);
    const byTag = new Map(report.rows.map((row) => [row.value, row]));
    expect(byTag.get("a")).toMatchObject({ trades: 2, withR: 1, net: { r: -1.064 } });
    expect(byTag.get("a")?.costR).toBeCloseTo(-2.008, 8);
    expect(byTag.get("b")?.net.r).toBeCloseTo(-0.814, 8);
    expect(byTag.get("b")?.costR).toBeCloseTo(-2.702, 8);
    expect(byTag.get("c")?.net.r).toBeNull();
    expect(byTag.get("c")?.costR).toBeUndefined();
  });

  it("tag reports: a field with its none bucket; the R of a cell with no R is null", () => {
    const t = [trade("2026-11-02", 1), trade("2026-11-03", null, { session: null })];
    const r = tagReportFigures(t, { id: "session", label: "Session", valuesOf: (x) => (x.session ? [x.session] : []), noneLabel: "No session" }, 0.1);
    expect(r.rows.map((x) => [x.label, x.none, x.net.r])).toEqual([
      ["London", false, 1],
      ["No session", true, null],
    ]);
    expect(r.cross["No session"]!["EUR/USD"]!.net.r).toBeNull();
  });
});

function snapshot(r: number | null, results: Record<string, "met" | "missed" | "na">, extra: Partial<GradeSnapshot> = {}): GradeSnapshot {
  return {
    schema: 1,
    gradedAt: "2026-11-02T10:00:00Z",
    outcome: "winner",
    discretionary: false,
    model: { id: "m1", name: "SLQ", passMark: 0.8 },
    groups: [
      {
        id: "g1",
        title: "I",
        graded: true,
        rules: Object.entries(results).map(([id, result]) => ({ id, text: `Rule ${id}`, kind: id === "h" ? ("hard" as const) : ("check" as const), appliesTo: "always" as const, mistakeTag: null, result })),
      },
    ],
    score: { basis: "sections", passed: 1, total: 1 },
    verdict: "ok",
    riskCapPct: 1,
    riskPct: 1,
    r,
    ...extra,
  } as GradeSnapshot;
}

describe("modelsReport (5C)", () => {
  it("uses only grades with R for each group and never invents a missing baseline", () => {
    const graded = [
      ...Array.from({ length: 19 }, () => ({ snapshot: snapshot(0.5, { a: "met", b: "met", c: "missed" }) })),
      { snapshot: snapshot(-1, { a: "missed" }) },
      { snapshot: snapshot(null, { a: "missed", b: "missed", c: "met" }) },
    ];
    const models = modelsReport([{ id: "m1", name: "SLQ", trades: [], graded }], 0.1);
    expect(models[0]!.rules).toMatchObject([
      { id: "a", kept: 19, missed: 1, costR: -1.5 },
      { id: "b", kept: 19, missed: 0, costR: null },
      { id: "c", kept: 0, missed: 19, costR: null },
    ]);
    expect(costlyRules(models)).toMatchObject([{ ruleId: "a", kept: 19, missed: 1, costR: -1.5 }]);
  });

  it("rule figures over the trades that kept it (Q56); cost against them; follow rate", () => {
    const graded = [{ snapshot: snapshot(2, { a: "met" }) }, { snapshot: snapshot(1, { a: "met" }) }, { snapshot: snapshot(-1, { a: "missed" }) }];
    const [m] = modelsReport([{ id: "m1", name: "SLQ", trades: [trade("2026-11-02", 2), trade("2026-11-03", 1), trade("2026-11-04", -1)], graded }], 0.1);
    const a = m!.rules.find((r) => r.id === "a")!;
    expect([a.applied, a.kept, a.missed]).toEqual([3, 2, 1]);
    expect(a.followRatePct).toBeCloseTo(66.67, 1);
    expect(a.keptNetR).toBe(3);
    expect(a.keptWinRatePct).toBe(100);
    expect(a.costR).toBe(-2.5);
    expect(m!.net.r).toBe(2);
  });

  it("discretionary trades and grades are left out (Q140); a rule outside the model is retired, listed last (Q-D)", () => {
    const graded = [{ snapshot: snapshot(1, { a: "met", old: "missed" }) }, { snapshot: snapshot(-3, { a: "missed" }, { discretionary: true }) }];
    const [m] = modelsReport([{ id: "m1", name: "SLQ", trades: [trade("2026-11-02", 1), trade("2026-11-03", -3, { discretionary: true })], graded, current: new Set(["a"]) }], 0.1);
    expect(m!.trades).toBe(1);
    expect(m!.graded).toBe(1);
    expect(m!.rules.map((r) => [r.id, r.retired])).toEqual([
      ["a", false],
      ["old", true],
    ]);
  });

  it("a model with no trades and no grades is not listed", () => {
    expect(modelsReport([{ id: "m2", name: "Empty", trades: [], graded: [] }], 0.1)).toEqual([]);
  });
});

describe("the realised drawdown's R depth (rules-auditor, 30 Nov)", () => {
  it("a partial exit at a new peak, then the rest at a loss: the depth in R is negative", () => {
    // +$600 on half the lots (new peak), then −$1,100 on the rest: net −$500, risk $1,000, R −0.5.
    const t = trade("2026-11-02", -0.5, { net: -500, gross: -500, commission: 0, lots: 2 });
    const fills = new Map([[t.id, { commission: 0, lots: 2, fills: [{ lots: 2, gross: null }, { lots: 1, gross: 600 }, { lots: 1, gross: -1100 }] }]]);
    const f = reportsFigures({ trades: [t], fills, openingBalance: 100_000, breakevenR: 0.1 });
    expect(f.drawdown!.max.usd).toBe(-1100);
    expect(f.drawdown!.max.r).toBeCloseTo(-1.1, 9);
  });
});
