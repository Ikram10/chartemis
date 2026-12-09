import { describe, expect, it } from "vitest";
import type { Dataset } from "@/lib/analytics/dataset";
import { BACKTEST_TRADES, CURRENT_RULE_IDS, SESSION_MAR } from "@/lab/backtest-data";
import { LAB_SETUPS, LAB_SLQ_ID, labSessionStats, labStatsInput } from "@/lab/backtest-stats";
import { liveStatsInput, sharedBreakeven } from "./live-stats-input";
import { backtestStats } from "./stats";

/** The live Stats input on the lab's sample trades gives the approved Checkpoint A figures. */
const datasetOf = (trades: typeof BACKTEST_TRADES) => {
  const lab = labStatsInput(trades);
  return {
    dataset: { trades: lab.trades.map((t) => ({ ...t, excursionR: lab.excursionOf!(t.id) })), grades: lab.grades, accounts: [{ breakevenR: 0.1 }], sources: { sessions: lab.sessionLabels!, windows: lab.windowLabels! } } as unknown as Pick<Dataset, "trades" | "grades" | "accounts" | "sources">,
    ruleSetOf: lab.ruleSetOf!,
  };
};
const SLQ = { id: LAB_SLQ_ID, name: "SLQ", groups: [{ archived: false, rules: [...CURRENT_RULE_IDS].map((id) => ({ id, archived: false })) }] } as never;

describe("the live Stats input (6C-i)", () => {
  it("a session reads exactly as the lab twin", () => {
    const { dataset, ruleSetOf } = datasetOf(SESSION_MAR);
    // Setups from your library's Setups categories, exit reasons from the dataset's own read.
    expect(backtestStats(liveStatsInput(dataset, [SLQ], ruleSetOf, undefined, false, [LAB_SETUPS]))).toEqual(labSessionStats("mar"));
  });

  it("V1.2 P1: Setups is the Setups category most used on the set; exit reasons come from the same read", () => {
    const { dataset, ruleSetOf } = datasetOf(SESSION_MAR);
    const spare = { id: "spare-setups", label: "Setups (2)" };
    const input = liveStatsInput(dataset, [SLQ], ruleSetOf, undefined, false, [spare, LAB_SETUPS]);
    expect(input.setups).toEqual(LAB_SETUPS);
    expect(input.exitReasonOf!(SESSION_MAR[0]!.id)).toBe(SESSION_MAR[0]!.exitReason);
    expect(liveStatsInput(dataset, [SLQ], ruleSetOf).setups).toBeUndefined();
    // Audit P0-7: MAE and MFE in R come from the dataset's own read too.
    expect(input.excursionOf!(SESSION_MAR[0]!.id)).toEqual(labStatsInput(SESSION_MAR).excursionOf!(SESSION_MAR[0]!.id));
  });

  it("a rule set keeps only its own trades", () => {
    const { dataset, ruleSetOf } = datasetOf(BACKTEST_TRADES);
    const ids = new Set(SESSION_MAR.map((t) => t.id));
    const v = backtestStats(liveStatsInput(dataset, [SLQ], ruleSetOf, ids));
    expect([v.counts.trades, v.ruleSets]).toEqual([15, 1]);
    expect(backtestStats(liveStatsInput(dataset, [SLQ], ruleSetOf)).ruleSets).toBe(2);
  });

  it("with one rule set picked on a session's Stats, All N logged still counts the whole session (Q194)", () => {
    const { dataset, ruleSetOf } = datasetOf(BACKTEST_TRADES);
    const ids = new Set(SESSION_MAR.map((t) => t.id));
    const whole = backtestStats(liveStatsInput(dataset, [SLQ], ruleSetOf));
    const picked = backtestStats(liveStatsInput(dataset, [SLQ], ruleSetOf, ids, true));
    expect(picked.counts.trades).toBe(15);
    expect(picked.all).toEqual(whole.all);
    // Across sessions, a rule set's page counts only its own trades.
    expect(backtestStats(liveStatsInput(dataset, [SLQ], ruleSetOf, ids)).all.trades).toBe(15);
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
