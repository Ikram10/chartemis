import { describe, expect, it } from "vitest";
import { labCustomStats, labPivot, labWhatIf } from "./reports-tools";

const r2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);

describe("tools on the fixture month (fixtures.md Tools, 5F)", () => {
  it("What-If target 2R: 5, 12 and 17 Nov capped (costs kept), 19 Nov already at 2R, the rest unchanged", () => {
    const w = labWhatIf(new URLSearchParams("target=2"));
    expect(r2(w.real.netR)).toBe(10.57);
    expect(r2(w.hypothetical.netR)).toBe(4.32);
    expect(w.changed).toEqual({ capped: 3, raised: 0 });
    expect(w.unchanged).toEqual({ noEvidence: 8, noR: 0 });
  });

  it("What-If skip SLQ: 6 trades left out, +10.89R over the other 6", () => {
    const w = labWhatIf(new URLSearchParams("skip=SLQ"));
    expect(w.leftOut.model).toBe(6);
    expect(r2(w.hypothetical.netR)).toBe(10.89);
  });

  it("What-If cut-off 13:00: 3, 11 and 17 Nov left out, +7.73R over 9", () => {
    const w = labWhatIf(new URLSearchParams("cutoff=13:00"));
    expect(w.leftOut.cutoff).toBe(3);
    expect(w.hypothetical.trades).toBe(9);
    expect(r2(w.hypothetical.netR)).toBe(7.73);
  });

  it("Pivot model × result, trades", () => {
    const g = labPivot(new URLSearchParams("rows=model&cols=result&metric=trades")).grid;
    expect(g.rows).toEqual(["SLQ", "Traditional SMC", "SMC 2.0"]);
    expect(g.cols).toEqual(["Win", "Breakeven", "Loss"]);
    expect(g.cells.map((r) => r.map((c) => c.trades))).toEqual([
      [2, 1, 3],
      [3, 1, 0],
      [0, 1, 1],
    ]);
  });

  it("Custom stats after a loss: 5, 11, 12, 17 and 19 Nov (a breakeven doesn't break the run)", () => {
    const c = labCustomStats(new URLSearchParams("cond=after-losses&n=1"));
    expect(c.trades.map((t) => t.day)).toEqual(["2026-11-19", "2026-11-17", "2026-11-12", "2026-11-11", "2026-11-05"]);
    expect(r2(c.matching.netR)).toBe(13.98);
    expect(c.rest.trades).toBe(7);
  });
});

describe("the live tools path equals the approved lab figures (5F-ii)", () => {
  const live = async (tab: "what-if" | "pivot" | "custom-stats", q: string) => (await import("./reports-figures")).labLiveReports(new URLSearchParams(q), tab).body;
  it("What-If, pivot and custom stats", async () => {
    const w = await live("what-if", "target=2");
    if (w?.tab !== "what-if") throw new Error("no What-If body");
    expect(r2(w.view.hypothetical.netR)).toBe(4.32);
    expect(w.view.changed).toEqual(labWhatIf(new URLSearchParams("target=2")).changed);
    const p = await live("pivot", "rows=model&cols=result&metric=trades");
    if (p?.tab !== "pivot") throw new Error("no pivot body");
    expect(p.view.grid.cells.map((r) => r.map((c) => c.trades))).toEqual(labPivot(new URLSearchParams("rows=model&cols=result&metric=trades")).grid.cells.map((r) => r.map((c) => c.trades)));
    const c = await live("custom-stats", "cond=after-losses&n=1");
    if (c?.tab !== "custom-stats") throw new Error("no custom stats body");
    expect(c.view.trades.map((t) => t.day)).toEqual(["2026-11-19", "2026-11-17", "2026-11-12", "2026-11-11", "2026-11-05"]);
    expect(c.view.trades[0]!.href).toBe("/lab/app-shell/trade/19-nov");
  });
});
