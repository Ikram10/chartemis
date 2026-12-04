import { describe, expect, it } from "vitest";
import type { Dataset } from "@/lib/analytics/dataset";
import { BACKTEST_TRADES, CURRENT_RULE_IDS, SESSION_MAR } from "@/lab/backtest-data";
import { LAB_SLQ_ID, labSessionStats, labStatsInput } from "@/lab/backtest-stats";
import { liveStatsInput, sharedBreakeven } from "./live-stats-input";
import { backtestStats } from "./stats";

/** The live Stats input on the lab's sample trades gives the approved Checkpoint A figures. */
const datasetOf = (trades: typeof BACKTEST_TRADES) => {
  const lab = labStatsInput(trades);
  return {
    dataset: { trades: lab.trades, grades: lab.grades, accounts: [{ breakevenR: 0.1 }], sources: { sessions: lab.sessionLabels!, windows: lab.windowLabels! } } as unknown as Pick<Dataset, "trades" | "grades" | "accounts" | "sources">,
    ruleSetOf: lab.ruleSetOf!,
  };
};
const SLQ = { id: LAB_SLQ_ID, name: "SLQ", groups: [{ archived: false, rules: [...CURRENT_RULE_IDS].map((id) => ({ id, archived: false })) }] } as never;

describe("the live Stats input (6C-i)", () => {
  it("a session reads exactly as the lab twin", () => {
    const { dataset, ruleSetOf } = datasetOf(SESSION_MAR);
    expect(backtestStats(liveStatsInput(dataset, [SLQ], ruleSetOf))).toEqual(labSessionStats("mar"));
  });

  it("a rule set keeps only its own trades", () => {
    const { dataset, ruleSetOf } = datasetOf(BACKTEST_TRADES);
    const ids = new Set(SESSION_MAR.map((t) => t.id));
    const v = backtestStats(liveStatsInput(dataset, [SLQ], ruleSetOf, ids));
    expect([v.counts.trades, v.ruleSets]).toEqual([15, 1]);
    expect(backtestStats(liveStatsInput(dataset, [SLQ], ruleSetOf)).ruleSets).toBe(2);
  });

  it("an archived rule isn't current, so it reads as no longer in the model (Q-D)", () => {
    const { dataset, ruleSetOf } = datasetOf(SESSION_MAR);
    const [first, ...rest] = [...CURRENT_RULE_IDS];
    const model = { id: LAB_SLQ_ID, name: "SLQ", groups: [{ archived: false, rules: [{ id: first, archived: true }, ...rest.map((id) => ({ id, archived: false }))] }] } as never;
    expect(liveStatsInput(dataset, [model], ruleSetOf).models[0]!.current.has(first!)).toBe(false);
  });

  it("the breakeven band the accounts share, else ±0.1R", () => {
    expect(sharedBreakeven([{ breakevenR: 0.2 }, { breakevenR: 0.2 }])).toBe(0.2);
    expect(sharedBreakeven([{ breakevenR: 0.2 }, { breakevenR: 0.1 }])).toBe(0.1);
    expect(sharedBreakeven([])).toBe(0.1);
  });
});
