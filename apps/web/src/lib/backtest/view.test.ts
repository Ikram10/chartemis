import { describe, expect, it } from "vitest";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { BT_SESSIONS, HASH_V1, HASH_V2 } from "@/lab/backtest-data";
import { homeView, pickCohort, rangeLabel, sessionView } from "./view";

describe("the live Backtesting views on the lab's sessions (6B-i)", () => {
  const home = homeView(LAB_BACKTEST, LAB_BT_BASE);

  it("each session's row has the approved 6A figures (fixtures.md \"Backtest\")", () => {
    for (const lab of BT_SESSIONS) {
      const live = home.sessions.find((s) => s.id === lab.id)!;
      expect(live.figures).toEqual(lab.figures);
      expect([live.trades, live.toGrade, live.discretionary]).toEqual([lab.trades, lab.toGrade, lab.discretionary]);
    }
  });

  it("the hero is SLQ's current rule set; the earlier set is a card (6C, fixtures.md \"Backtest\")", () => {
    expect(home.hero!.title).toBe("SLQ · latest rules (graded since 23 Nov 2026)");
    expect(Math.round(home.hero!.figures.netR * 100) / 100).toBe(5.13);
    expect(home.hero!.figures.trades).toBe(12);
    expect(home.hero!.statsHref).toContain(`cohort=${HASH_V2}`);
    expect(home.hero!.compareHref).toBeNull();
    expect(home.earlier!.map((c) => [c.hash, c.current, c.figures.trades, Math.round(c.figures.netR * 100) / 100])).toEqual([[HASH_V1, false, 20, 9.95]]);
    expect(home.earlierTitle).toBe("Earlier SLQ rule sets");
  });

  it("never mixes two models in a set: each model's current set is apart", () => {
    const other = { ...LAB_BACKTEST.trades[0]!, id: "x-1", snapshot: { ...LAB_BACKTEST.trades[0]!.snapshot!, model: { ...LAB_BACKTEST.trades[0]!.snapshot!.model, id: "other", name: "Other" }, gradedAt: "2026-12-02T18:00:00Z" } };
    const v = homeView({ ...LAB_BACKTEST, trades: [...LAB_BACKTEST.trades, other] }, LAB_BT_BASE);
    expect(v.hero!.title).toBe("Other · latest rules (graded since 2 Dec 2026)");
    expect(v.hero!.figures.trades).toBe(1);
    expect(v.earlier!.map((c) => [c.model, c.current])).toEqual([["SLQ", false], ["SLQ", true]]);
    expect(v.earlierTitle).toBe("Other rule sets");
  });

  it("counts discretionary and ungraded trades apart, and links the first to grade", () => {
    expect(home.discretionary.trades).toBe(LAB_BACKTEST.trades.filter((t) => t.snapshot?.discretionary).length);
    expect(home.notGraded).toBe(LAB_BACKTEST.trades.filter((t) => !t.snapshot).length);
    expect(home.notGradedHref).toBe(`${LAB_BT_BASE}/mar`);
  });

  it("describes a session with its range and sizing", () => {
    expect(sessionView(LAB_BACKTEST, "mar", LAB_BT_BASE)!.description).toContain("market 2–20 Mar 2026");
    expect(rangeLabel("2025-12-20", "2026-01-09")).toBe("20 Dec 2025–9 Jan 2026");
  });
});

describe("the rule-set picker's order (rules-auditor, 3 Dec)", () => {
  it("models in the order first graded, newest set first within each", () => {
    const base = LAB_BACKTEST.trades[0]!;
    const mk = (id: string, model: string, gradedAt: string, hashRule: string) => ({
      ...base,
      id,
      snapshot: { ...base.snapshot!, gradedAt, model: { ...base.snapshot!.model, id: model, name: model }, groups: base.snapshot!.groups.map((g, i) => (i === 0 ? { ...g, id: `${g.id}-${hashRule}` } : g)) },
    });
    const trades = [mk("a1", "A", "2026-11-01T10:00:00Z", "1"), mk("b5", "B", "2026-11-05T10:00:00Z", "1"), mk("a9", "A", "2026-11-09T10:00:00Z", "2"), mk("b2", "B", "2026-11-02T10:00:00Z", "2")];
    const pick = pickCohort(trades, [], LAB_BACKTEST.timeZone, {}, LAB_BT_BASE);
    expect(pick.options.map((o) => o.label.split(" · ")[0] + ":" + o.label.includes("latest"))).toEqual(["A:true", "A:false", "B:true", "B:false"]);
  });
});

describe("a rule-set link that no longer matches (ux-reviewer, 3 Dec)", () => {
  const pick = (p: { model?: string; cohort?: string }) => pickCohort(LAB_BACKTEST.trades, LAB_BACKTEST.models, LAB_BACKTEST.timeZone, p, LAB_BT_BASE);
  const model = LAB_BACKTEST.trades.find((t) => t.snapshot)!.snapshot!.model.id;
  it("an empty query falls back quietly; a stale or bad one says so", () => {
    expect(pick({}).missing).toBe(false);
    expect(pick({ model }).missing).toBe(false);
    expect(pick({ model, cohort: HASH_V1 }).missing).toBe(false);
    expect(pick({ model, cohort: "bogus" }).missing).toBe(true);
    expect(pick({ model: "bogus" }).missing).toBe(true);
    expect(pick({ cohort: HASH_V2 }).missing).toBe(true);
  });
});
