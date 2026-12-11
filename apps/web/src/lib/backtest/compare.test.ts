import { describe, expect, it } from "vitest";
import { ARCHIVED_RULE_ID, HASH_V1, HASH_V2, LAB_COMPARE_INPUT, LIVE_V1, LIVE_V2, SESSION_MAR } from "@/lab/backtest-data";
import { compareView } from "./compare";

const view = (p: Parameters<typeof compareView>[1] = {}, input = LAB_COMPARE_INPUT) => compareView(input, p);

describe("Live vs Backtest, shared builder (6C-ii)", () => {
  it("defaults to the model's active rule set (Q193) and live trades on the same rules (Q180)", () => {
    const v = view();
    expect([v.modelId, v.cohortValue, v.liveValue]).toEqual(["slq", HASH_V2, "same"]);
    expect(v.backtest.trades).toBe(SESSION_MAR.filter((t) => t.snapshot && !t.snapshot.discretionary).length);
    expect(v.live.trades).toBe(LIVE_V2.length);
    expect(v.missingNote).toBeNull();
    expect(v.backtestLabel).toContain("Present rules");
  });

  it("an earlier set from the URL compares with live trades on that set", () => {
    const v = view({ model: "slq", cohort: HASH_V1 });
    expect([v.cohortValue, v.live.trades]).toEqual([HASH_V1, LIVE_V1.length]);
  });

  it("the live side can be every live trade on the model, or one live rule set", () => {
    expect(view({ live: "all" }).live.trades).toBe(LIVE_V1.length + LIVE_V2.length);
    const one = view({ live: HASH_V1 });
    expect([one.liveValue, one.live.trades]).toEqual([HASH_V1, LIVE_V1.length]);
    // The live set on the backtest side's rules is "same", not listed again.
    expect(view().liveOptions.map((o) => o.value)).toEqual(["same", "all", HASH_V1]);
  });

  it("a stale model, set or live side falls back and says so", () => {
    expect(view({ model: "gone" }).missingNote).toContain("SLQ is shown");
    expect(view({ model: "slq", cohort: "bogus" }).missingNote).toContain("showing present rules");
    expect(view({ live: "bogus" }).missingNote).toContain("same rules are shown");
    expect(view({ live: "bogus" }).liveValue).toBe("same");
  });

  it("a rule set with no model finds its model by the hash", () => {
    const v = view({ cohort: HASH_V1 });
    expect([v.modelId, v.cohortValue, v.missingNote]).toEqual(["slq", HASH_V1, null]);
  });

  it("friction outside 0–1R is 0R, with a note; inside it lowers the backtest side only", () => {
    expect(view({ friction: "2" }).frictionR).toBe(0);
    expect(view({ friction: "2" }).frictionNote).toContain("outside 0–1R");
    const raw = view();
    const f = view({ friction: "0.1" });
    expect(f.live).toEqual(raw.live);
    expect(f.backtest.netR).toBeCloseTo(raw.backtest.netR - 0.1 * raw.backtest.withR, 10);
  });

  it("a model with no live trades reads 0 live trades, never invented figures", () => {
    const v = view({}, { ...LAB_COMPARE_INPUT, live: [] });
    expect(v.live.trades).toBe(0);
    expect(v.live.expectancyR).toBeNull();
    expect(v.smallSample).toBe(true);
  });

  it("with no backtest set at all there is no model", () => {
    const v = view({}, { ...LAB_COMPARE_INPUT, backtest: [] });
    expect([v.modelId, v.backtest.trades, v.modelOptions.length]).toEqual([null, 0, 0]);
  });

  it("says so when nothing is graded on the present rules yet (Q193)", () => {
    const edited = { ...LAB_COMPARE_INPUT, presentHashes: new Map([["slq", "0000000000000000"]]) };
    const v = view({}, edited);
    expect(v.cohortValue).toBe(HASH_V2);
    expect(v.missingNote).toContain("No backtest trades graded on your present SLQ rules yet");
  });

  it("names a set the same on both sides: the backtest's first grade, or Present rules", () => {
    const v = view({ model: "slq", cohort: HASH_V2, live: HASH_V1 });
    expect(v.backtestLabel).toBe("Backtest · Present rules · 12 trades");
    expect(v.liveLabel).toBe("Live · Rules as of 10 Nov 2026 · 5 trades");
    expect(view({ model: "slq", cohort: HASH_V1 }).cohortOptions.map((o) => o.label)).toEqual(["Present rules · 12 trades", "Rules as of 10 Nov 2026 · 20 trades"]);
  });

  it("differences net R over the first N trades each side, not over unequal counts", () => {
    const v = view({ model: "slq", cohort: HASH_V1, live: "same" });
    expect(v.firstN!.n).toBe(5);
    expect(v.firstN!.deltaR).toBeCloseTo(v.liveCurve.points[4]!.cumR - v.backtestCurve.points[4]!.cumR, 10);
  });

  it("counts only trades with R toward the small sample", () => {
    const thirty = Array.from({ length: 30 }, (_, i) => ({ ...LIVE_V2[i % LIVE_V2.length]!, id: `l-${i}`, r: i === 0 ? null : 1 }));
    expect(view({}, { ...LAB_COMPARE_INPUT, live: thirty }).live.trades).toBe(30);
    expect(view({}, { ...LAB_COMPARE_INPUT, live: thirty }).smallSample).toBe(true);
  });

  it("marks a retired rule only when the model's present rules are known (Q-D)", () => {
    const known = view({ model: "slq", cohort: HASH_V1 }).drift.find((r) => r.ruleId === ARCHIVED_RULE_ID)!;
    expect(known.retired).toBe(true);
    const unknown = view({ model: "slq", cohort: HASH_V1 }, { ...LAB_COMPARE_INPUT, presentRuleIds: new Map() }).drift.find((r) => r.ruleId === ARCHIVED_RULE_ID)!;
    expect(unknown.retired).toBe(false);
  });
});

it("the lab routes' rule-set hash is version 1's (lab/routes.ts hard-codes it)", () => {
  expect(HASH_V1).toBe("77be7c77f7714bd3");
});

describe("process vs outcome per side (Ikram, 11 Dec 2026)", () => {
  it("counts each side's graded trades by result, within the rules over the graded", () => {
    const v = compareView(LAB_COMPARE_INPUT, {});
    for (const side of [v.process.live, v.process.backtest]) {
      const sum = Object.values(side.cells).reduce((n, c) => n + c.trades, 0);
      expect(sum).toBe(side.graded);
      const kept = side.cells["earned-win"].trades + side.cells["good-loss"].trades + side.cells["kept-breakeven"].trades;
      expect(side.withinPct).toBe(side.graded ? (kept / side.graded) * 100 : null);
    }
    expect(v.process.backtest.graded).toBeGreaterThan(0);
  });
  it("leaves out a trade with no R, and a rule break that won is a lucky win", async () => {
    const { processSide } = await import("./compare");
    const t = LAB_COMPARE_INPUT.backtest.find((x) => x.snapshot && !x.snapshot.discretionary && x.snapshot.verdict !== "open");
    expect(t).toBeDefined();
    expect(processSide([{ ...t!, r: null }]).graded).toBe(0);
    const broke = { ...t!, r: 2, aPlus: false, snapshot: { ...t!.snapshot!, verdict: "rule-break" as const } };
    expect(processSide([broke]).cells["lucky-win"]).toEqual({ trades: 1, netR: 2 });
  });
});
