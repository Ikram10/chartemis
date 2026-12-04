import { ruleHash } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import {
  ARCHIVED_RULE_ID,
  BT_COHORT_CARDS,
  BT_DISCRETIONARY,
  BT_NOT_GRADED,
  BT_SESSIONS,
  compareView,
  HASH_V1,
  HASH_V2,
  LIVE_V1,
  LIVE_V2,
  SESSION_JAN,
  SESSION_MAR,
  workbenchPreview,
  WORKBENCH_ROW,
} from "./backtest-data";

/** docs/design/fixtures.md "Backtest", hand calculated. */
describe("fixtures.md Backtest", () => {
  it("one rewording keeps the cohort, one edit starts a new one (Q177, Q184)", () => {
    const reworded = SESSION_JAN.slice(14).map((t) => t.snapshot!);
    expect(reworded[0]!.groups.flatMap((g) => g.rules).find((r) => r.id === "slq.s5.no-early-exit")!.text).toMatch(/^No early exit: /);
    for (const s of reworded) expect(ruleHash(s)).toBe(HASH_V1);
    expect(HASH_V2).not.toBe(HASH_V1);
    expect(SESSION_MAR[0]!.snapshot!.groups.flatMap((g) => g.rules).some((r) => r.id === ARCHIVED_RULE_ID)).toBe(false);
  });

  it("cohorts: version 1 (20 trades) then version 2 (12, current); 2 discretionary apart, 1 not graded", () => {
    expect(BT_COHORT_CARDS.map((c) => [c.hash, c.figures.trades, c.current])).toEqual([
      [HASH_V1, 20, false],
      [HASH_V2, 12, true],
    ]);
    expect(BT_COHORT_CARDS.map((c) => c.label)).toEqual(["Rules as of 10 Nov 2026 · 20 trades", "Rules as of 23 Nov 2026 · 12 trades"]);
    expect(BT_DISCRETIONARY.trades).toBe(2);
    expect(BT_DISCRETIONARY.netR).toBeCloseTo(0.15, 9);
    expect(BT_NOT_GRADED).toBe(1);
  });

  it("version 1 cohort: +9.95R, 9 W / 2 BE / 9 L, 45%, PF 2.11, expectancy +0.50R, deepest fall −2.10R, Discipline 97", () => {
    const f = BT_COHORT_CARDS[0]!.figures;
    expect(f).toMatchObject({ trades: 20, wins: 9, breakevens: 2, losses: 9 });
    expect(f.netR).toBeCloseTo(9.95, 9);
    expect(f.winRatePct).toBeCloseTo(45, 9);
    expect(f.profitFactor).toBeCloseTo(2.1124, 3);
    expect(f.expectancyR).toBeCloseTo(0.4975, 9);
    expect(f.maxDrawdownR).toBeCloseTo(-2.1, 9);
    expect(f.discipline).toBeCloseTo(97, 9);
  });

  it("version 2 cohort: +5.13R, 5 W / 1 BE / 6 L, 41.7%, PF 1.86, expectancy +0.43R, deepest fall −2.10R, Discipline 95", () => {
    const f = BT_COHORT_CARDS[1]!.figures;
    expect(f).toMatchObject({ trades: 12, wins: 5, breakevens: 1, losses: 6 });
    expect(f.netR).toBeCloseTo(5.13, 9);
    expect(f.profitFactor).toBeCloseTo(1.8632, 3);
    expect(f.expectancyR).toBeCloseTo(0.4275, 9);
    expect(f.maxDrawdownR).toBeCloseTo(-2.1, 9);
    expect(f.discipline).toBeCloseTo(95, 9);
  });

  it("sessions list their rule-following figures, trades to grade and discretionary count", () => {
    expect(BT_SESSIONS.map((s) => [s.name, s.trades, s.toGrade, s.discretionary, s.figures.trades])).toEqual([
      ["SLQ London · Mar 2026", 15, 1, 2, 12],
      ["SLQ London · Jan 2026", 20, 0, 0, 20],
    ]);
  });

  it("live sets: version 1 +1.76R over 5; version 2 +1.04R over 12, deepest fall −3.15R, Discipline 86.7", () => {
    expect(LIVE_V1.reduce((a, t) => a + t.r, 0)).toBeCloseTo(1.76, 9);
    const v = compareView({});
    expect(v.live).toMatchObject({ trades: 12, wins: 4, breakevens: 1, losses: 7 });
    expect(v.live.netR).toBeCloseTo(1.04, 9);
    expect(v.live.maxDrawdownR).toBeCloseTo(-3.15, 9);
    expect(v.live.discipline).toBeCloseTo((52 / 60) * 100, 9);
    expect(LIVE_V2).toHaveLength(12);
  });

  it("Compare, default: current cohort against live on the same rules; small-sample note", () => {
    const v = compareView({});
    expect(v.backtest.netR).toBeCloseTo(5.13, 9);
    expect(v.smallSample).toBe(true);
    expect(v.points).toHaveLength(13);
    expect(v.points[3]).toMatchObject({ n: 3, backtest: expect.closeTo(-0.2, 9), live: expect.closeTo(-0.3, 9) });
  });

  it("Compare, friction 0.10R: +3.93R, PF 1.61, deepest fall −2.30R; the raw line stays +5.13R", () => {
    const v = compareView({ friction: "0.1" });
    expect(v.backtest.netR).toBeCloseTo(3.93, 9);
    expect(v.backtest.profitFactor).toBeCloseTo(1.6124, 3);
    expect(v.backtest.maxDrawdownR).toBeCloseTo(-2.3, 9);
    expect(v.points.at(-1)!.backtestRaw).toBeCloseTo(5.13, 9);
    expect(v.points.at(-1)!.backtest).toBeCloseTo(3.93, 9);
    expect(compareView({ friction: "-1" }).frictionR).toBe(0);
  });

  it("Compare, all live trades: 17 trades, +2.80R", () => {
    const v = compareView({ live: "all" });
    expect(v.live.trades).toBe(17);
    expect(v.live.netR).toBeCloseTo(2.8, 9);
  });

  it("drift: no early exit −25 pts, window −16.7, DXY −8.3, entry +8.3, the rest 0", () => {
    const rows = compareView({}).drift;
    expect(rows.slice(0, 4).map((r) => [r.ruleId, Math.round(r.deltaPts! * 100) / 100])).toEqual([
      ["slq.s5.no-early-exit", -25],
      ["slq.s1.window", -16.67],
      ["slq.s2.dxy-confirmed", -8.33],
      ["slq.s3.entry-fvg-ob", 8.33],
    ]);
    expect(rows.slice(4).every((r) => r.deltaPts === 0)).toBe(true);
    expect(rows.every((r) => !r.lowSample && !r.retired)).toBe(true);
  });

  it("drift on the earlier cohort marks the archived rule as no longer in the model (Q-D)", () => {
    const row = compareView({ model: "slq", cohort: HASH_V1, live: "all" }).drift.find((r) => r.ruleId === ARCHIVED_RULE_ID)!;
    expect(row).toMatchObject({ retired: true, lowSample: true, live: { met: 4, decided: 5 }, backtest: { met: 18, decided: 20 } });
  });

  it("the workbench row: 7.14 lots on 14 pips, $35.70 commission, +1.96R after costs, London, window 9–10am (a DST-mismatch week)", () => {
    // 1% of 100,000 = $1,000; 14 pips × $10 = $140 per lot → 7.142… → 7.14 lots; $5 × 7.14 = $35.70.
    // Gross 28 pips × $10 × 7.14 = $1,999.20; net $1,963.50; risk $999.60 → +1.9643R.
    const p = workbenchPreview(WORKBENCH_ROW);
    expect(p.sizing).toMatchObject({ lots: 7.14, kind: "risk", commission: 35.7, aboveSessionRisk: false });
    expect(p.derived!.r).toMatchObject({ kind: "ok", r: expect.closeTo(1963.5 / 999.6, 9) });
    expect(p.derived!.session).toBe("london");
    // 23 Mar 2026: New York is on summer time, London not yet (8–29 Mar), so the window label moves (audit_rubric §4).
    expect(p.derived!.window).toBe("9 - 10am");
  });
});
