import { describe, expect, it } from "vitest";
import { LAB_BACKTEST, LAB_BACKTEST_EDITED, LAB_BACKTEST_SESSIONS, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { labStatsInput } from "@/lab/backtest-stats";
import type { BtTrade } from "@/lab/backtest-data";
import { backtestStats } from "./stats";
import { BT_SESSIONS, HASH_V1, HASH_V2 } from "@/lab/backtest-data";
import { cohortStatsHref, homeView, pickCohort, rangeLabel, sessionView } from "./view";

const statsOf = (m: string, h: string) => cohortStatsHref(LAB_BT_BASE, m, h);

describe("the live Backtesting views on the lab's sessions (6B-i)", () => {
  const home = homeView(LAB_BACKTEST, LAB_BT_BASE);

  it("each session's row has the approved 6A figures (fixtures.md \"Backtest\")", () => {
    for (const lab of BT_SESSIONS) {
      const live = home.sessions.find((s) => s.id === lab.id)!;
      expect(live.figures).toEqual(lab.figures);
      expect([live.trades, live.toGrade, live.discretionary]).toEqual([lab.trades, lab.toGrade, lab.discretionary]);
    }
  });

  it("the hero is SLQ's active rule set (present rules, Q193); the earlier set is a card (fixtures.md \"Backtest\")", () => {
    expect(home.hero!.title).toBe("SLQ · present rules (graded since 23 Nov 2026)");
    expect(Math.round(home.hero!.figures!.netR * 100) / 100).toBe(5.13);
    expect(home.hero!.figures!.trades).toBe(12);
    expect(home.hero!.note).toContain("1 earlier SLQ rule set is below");
    expect(home.hero!.statsHref).toContain(`cohort=${HASH_V2}`);
    expect(home.hero!.compareHref).toBeNull();
    expect(home.earlier!.map((c) => [c.hash, c.current, c.figures.trades, Math.round(c.figures.netR * 100) / 100])).toEqual([[HASH_V1, false, 20, 9.95]]);
    expect(home.earlierTitle).toBe("Earlier SLQ rule sets");
  });

  it("never mixes two models in a set: each model's current set is apart", () => {
    const other = { ...LAB_BACKTEST.trades[0]!, id: "x-1", snapshot: { ...LAB_BACKTEST.trades[0]!.snapshot!, model: { ...LAB_BACKTEST.trades[0]!.snapshot!.model, id: "other", name: "Other" }, gradedAt: "2026-12-02T18:00:00Z" } };
    const v = homeView({ ...LAB_BACKTEST, trades: [...LAB_BACKTEST.trades, other] }, LAB_BT_BASE);
    // "Other" has no present rules read, so its newest set stands in, labelled so.
    expect(v.hero!.title).toBe("Other · latest rules graded (graded since 2 Dec 2026)");
    expect(v.hero!.figures!.trades).toBe(1);
    expect(v.earlier!.map((c) => [c.model, c.current])).toEqual([["SLQ", true], ["SLQ", false]]);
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
    const pick = pickCohort(trades, { models: [], presentHashes: new Map(), timeZone: LAB_BACKTEST.timeZone }, {}, statsOf);
    expect(pick.options.map((o) => o.label.split(" · ")[0] + ":" + o.label.includes("latest rules graded"))).toEqual(["A:true", "A:false", "B:true", "B:false"]);
  });
});

describe("a rule-set link that no longer matches (ux-reviewer, 3 Dec)", () => {
  const pick = (p: { model?: string; cohort?: string }) => pickCohort(LAB_BACKTEST.trades, LAB_BACKTEST, p, statsOf);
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

describe("the active rule set (Q193, 4 Dec)", () => {
  it("after an edit with nothing graded on the present rules, the hero says so, with no figures, and every set is a card", () => {
    const v = homeView(LAB_BACKTEST_EDITED, LAB_BT_BASE);
    expect(v.hero!.title).toBe("SLQ · present rules");
    expect(v.hero!.figures).toBeNull();
    expect(v.hero!.statsHref).toBeNull();
    expect(v.hero!.note).toContain("No trades graded on your present SLQ rules yet");
    expect(v.hero!.note).toContain("2 earlier SLQ rule sets are below");
    expect(v.earlier!.map((c) => [c.hash, c.current])).toEqual([
      [HASH_V2, false],
      [HASH_V1, false],
    ]);
  });

  it("Compare links come with a compare base", () => {
    const v = homeView(LAB_BACKTEST, LAB_BT_BASE, `${LAB_BT_BASE}/compare`);
    expect(v.hero!.compareHref).toBe(`${LAB_BT_BASE}/compare?model=slq&cohort=${HASH_V2}`);
  });
});

describe("a session's rule-set filter (Q194, 4 Dec)", () => {
  const all = "/s/stats";
  const href = (m: string, h: string) => `/s/stats?model=${m}&cohort=${h}`;
  const pick = (p: { model?: string; cohort?: string }) => pickCohort(LAB_BACKTEST.trades, LAB_BACKTEST, p, href, all);
  it("pools every set by default, with All rule sets first", () => {
    const p = pick({});
    expect(p.cohort).toBeNull();
    expect(p.title).toBe("All rule sets");
    expect(p.sets).toBe(2);
    expect(p.options[0]).toMatchObject({ key: "all", href: all, active: true });
    expect(p.options.slice(1).map((o) => o.active)).toEqual([false, false]);
  });
  it("a set from the URL filters; a stale one falls back to pooled and says so", () => {
    expect(pick({ model: "slq", cohort: HASH_V1 }).cohort!.hash).toBe(HASH_V1);
    const stale = pick({ model: "slq", cohort: "bogus" });
    expect([stale.cohort, stale.missing]).toEqual([null, true]);
  });
});

describe("a session graded across a model edit (Q194, lab May session)", () => {
  const may = LAB_BACKTEST_SESSIONS.trades.filter((t) => t.session === "may") as readonly BtTrade[];
  const pick = (p: { model?: string; cohort?: string }) => pickCohort(may, LAB_BACKTEST_SESSIONS, p, (m, h) => `/s?model=${m}&cohort=${h}`, "/s");
  it("pooled, its Stats say two rule sets; one set alone says one, and the counts add up", () => {
    const pooled = backtestStats(labStatsInput(may));
    expect(pick({}).sets).toBe(2);
    expect(pooled.ruleSets).toBe(2);
    const v1 = pick({ model: "slq", cohort: HASH_V1 }).cohort!;
    const v2 = pick({ model: "slq", cohort: HASH_V2 }).cohort!;
    expect([v1.trades.length, v2.trades.length]).toEqual([4, 4]);
    const one = backtestStats(labStatsInput(v1.trades as readonly BtTrade[]));
    expect(one.ruleSets).toBe(1);
    expect(one.figures.trades + backtestStats(labStatsInput(v2.trades as readonly BtTrade[])).figures.trades).toBe(pooled.figures.trades);
  });
});
