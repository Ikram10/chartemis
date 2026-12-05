import { describe, expect, it } from "vitest";
import { calendarMonth, dashboardFigures, disciplineView, healthView, sectionLabels } from "@/lib/dashboard/figures";
import { LAB_DASHBOARD, LAB_GRADED, LAB_JOURNALED, labDashboardFor } from "./dashboard-figures";
import { calendarDays } from "./system-data";
import { FIXTURE_SUMMARY, STARTING_BALANCE } from "./fixtures";
import { labTradeOf } from "./reports-data";
import { TRADE_ROWS } from "./trades-data";

const axis = (key: string) => LAB_DASHBOARD.health.axes.find((a) => a.key === key)!;

describe("Dashboard figures on the fixture month (Phase 5B, fixtures.md Derived and Health)", () => {
  it("reproduces the Derived line", () => {
    expect(LAB_DASHBOARD.trades).toBe(12);
    expect(LAB_DASHBOARD.withR).toBe(12);
    const r = LAB_DASHBOARD.series.reduce((s, p) => s + (p.r ?? 0), 0);
    const money = LAB_DASHBOARD.series.reduce((s, p) => s + p.money, 0);
    expect(r).toBeCloseTo(10.57, 2);
    expect(money).toBeCloseTo(10_554.45, 2);
    expect(LAB_DASHBOARD.daily).toHaveLength(12);
    expect(LAB_DASHBOARD.balance!.points.at(-1)!.balance).toBeCloseTo(STARTING_BALANCE + 10_554.45, 2);
  });

  it("finds the realised drawdown fill by fill: −1.14% of peak; its R depth −1.18R, each fill its share of R (rules-auditor, 30 Nov)", () => {
    const dd = LAB_DASHBOARD.maxDrawdown!;
    expect(dd.r).toBeCloseTo(-1.18, 2);
    expect(dd.money).toBeCloseTo(-1_182.725, 3);
    expect(dd.pct).toBeCloseTo(-1.139, 3);
    expect(dd.from).toBe("5 Nov");
    // The trough is 12 Nov's entry fill: half its commission is paid before the exit (feature-parity "Realised").
    expect(dd.trough).toBe("12 Nov");
  });

  it("gives Discipline 91 with the five section rates", () => {
    expect(Math.round(LAB_DASHBOARD.discipline.score!)).toBe(FIXTURE_SUMMARY.disciplineScore);
    expect(LAB_DASHBOARD.discipline.graded).toBe(11);
    expect(LAB_DASHBOARD.discipline.axes!.map((a) => a.label)).toEqual(["Context", "Liquidity", "Trigger", "Execution", "Management"]);
    expect(LAB_DASHBOARD.discipline.axes!.map((a) => Math.round(a.value!))).toEqual(FIXTURE_SUMMARY.starPassRatesPct);
  });

  it("gives the Health score with each axis's value and score (fixtures.md Health)", () => {
    expect(axis("winRate").value).toBeCloseTo(41.67, 2);
    expect(axis("winRate").score).toBeCloseTo(69.44, 2);
    expect(axis("profitFactor").value).toBeCloseTo(3.54, 2);
    expect(axis("profitFactor").score).toBe(100);
    expect(axis("avgWinLoss").value).toBeCloseTo(2.83, 2);
    expect(axis("avgWinLoss").score).toBe(100);
    expect(axis("recoveryFactor").value).toBeCloseTo(8.92, 2);
    expect(axis("recoveryFactor").score).toBe(100);
    expect(axis("maxDrawdown").value).toBeCloseTo(-1.14, 2);
    expect(axis("maxDrawdown").score).toBeCloseTo(98.86, 2);
    expect(axis("consistency").value).toBeCloseTo(19.02, 2);
    expect(axis("consistency").score).toBeCloseTo(80.98, 2);
    expect(LAB_DASHBOARD.health.score).toBeCloseTo(93.29, 2);
    expect(Math.round(LAB_DASHBOARD.health.score!)).toBe(93);
    expect(LAB_DASHBOARD.health.withR).toBe(12);
  });

  it("puts the scatter, recent trades and calendar on the same trades", () => {
    expect(LAB_DASHBOARD.scatter).toHaveLength(12);
    expect(LAB_DASHBOARD.recent).toHaveLength(12);
    expect(LAB_DASHBOARD.recent[0]!.label).toBe("19 Nov");
    const nov = calendarMonth(LAB_DASHBOARD.daily, 2026, 11, new Set(["2026-11-04"]));
    expect(nov.tradingDays).toBe(12);
    expect(nov.net.r).toBeCloseTo(10.57, 2);
    expect(nov.days[4]).toEqual({ r: null, money: 0, pips: 0, trades: 0, journaled: true });
  });

  it("marks the same journaled days as the lab calendar", () => {
    const nov = calendarMonth(LAB_DASHBOARD.daily, 2026, 11, LAB_JOURNALED);
    const lab = calendarDays();
    for (const [day, d] of Object.entries(lab)) expect(nov.days[Number(day)]?.journaled ?? false).toBe(d.journaled ?? false);
    for (const [day, d] of Object.entries(lab)) if (d.r !== undefined) expect(nov.days[Number(day)]!.r).toBeCloseTo(d.r, 9);
  });

  it("a later range starts from the balance before its first trade, not the base (rules audit 2)", () => {
    const f = labDashboardFor({ range: "custom", from: "2026-11-16", to: "2026-11-19" }).figures!;
    expect(f.balance!.start).toBeCloseTo(106_776.53, 2);
    expect(f.balance!.points.at(-1)!.balance).toBeCloseTo(110_554.45, 2);
  });

  it("follows the URL's filters", () => {
    expect(labDashboardFor({ symbol: "USD/CAD" }).figures!.trades).toBeLessThan(12);
    expect(labDashboardFor({}).narrowed).toBe(false);
  });
});

describe("Dashboard figures, boundary cases", () => {
  const base = TRADE_ROWS.map(labTradeOf);
  const noR = base.map((t) => ({ ...t, r: null, risk: null }));

  it("an empty set gives no figure, never 0", () => {
    const f = dashboardFigures({ trades: [], graded: [], startBalance: 100_000, breakevenR: 0.1, timeZone: "Europe/London" });
    expect(f.maxDrawdown).toBeNull();
    expect(f.health.score).toBeNull();
    expect(f.discipline.score).toBeNull();
    expect(f.discipline.axes).toBeNull();
    expect(f.recent).toEqual([]);
  });

  it("trades with no R stay out of R figures and the scatter", () => {
    const f = dashboardFigures({ trades: noR, graded: [], startBalance: 100_000, breakevenR: 0.1, timeZone: "Europe/London" });
    expect(f.withR).toBe(0);
    expect(f.scatter).toEqual([]);
    expect(f.daily.every((d) => d.r === null && d.result === null)).toBe(true);
    // Result-based axes have no data; money-based ones still score.
    expect(f.health.axes.find((a) => a.key === "winRate")!.score).toBeNull();
    expect(f.health.axes.find((a) => a.key === "maxDrawdown")!.score).not.toBeNull();
  });

  it("mixed currencies: no balance, no drawdown, and the money axes left out (Q93)", () => {
    const f = dashboardFigures({ trades: base, graded: [], startBalance: null, breakevenR: 0.1, timeZone: "Europe/London" });
    expect(f.balance).toBeNull();
    expect(f.maxDrawdown).toBeNull();
    const h = healthView(base, null, 0.1);
    for (const key of ["maxDrawdown", "recoveryFactor", "consistency"]) expect(h.axes.find((a) => a.key === key)!.score).toBeNull();
    expect(h.score).not.toBeNull();
  });

  it("Discipline counts only rule-following trades; a discretionary-only set has no score (Q140)", () => {
    const disc = LAB_GRADED.slice(0, 3).map((g) => ({ snapshot: { ...g.snapshot, discretionary: true } }));
    const v = disciplineView(disc);
    expect(v.score).toBeNull();
    expect(v.graded).toBe(0);
    expect(v.discretionary).toBe(3);
  });

  it("a profit with no fall scores Recovery factor 100 (Ikram, 29 Nov 2026)", () => {
    const wins = base.filter((t) => (t.r ?? 0) > 0.1);
    const h = healthView(wins, 100_000, 0.1);
    const rf = h.axes.find((a) => a.key === "recoveryFactor")!;
    expect(rf.value).toBe(Number.POSITIVE_INFINITY);
    expect(rf.score).toBe(100);
  });

  it("no radar when graded sections differ", () => {
    expect(disciplineView([]).axes).toBeNull();
  });
});

describe("sectionLabels (V1.1 P1-1: names, never numerals)", () => {
  it("shortens to the part before ' & ', and keeps full titles where two would read the same", () => {
    expect(sectionLabels(["Liquidity & DXY", "Context"])).toEqual(["Liquidity", "Context"]);
    expect(sectionLabels(["Entry & Trigger", "Entry & Risk", "Exit"])).toEqual(["Entry & Trigg…", "Entry & Risk", "Exit"]);
  });
});
