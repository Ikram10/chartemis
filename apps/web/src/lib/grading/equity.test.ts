import { describe, expect, it } from "vitest";
import { equityEventsOf, equityPath, reducedRiskAt, type EquityEvent } from "./equity";

const RULE = { triggerPct: -5, restoreFraction: 0.5, reducedRiskPct: 0.5 } as never;
const t = (at: number, amount: number): EquityEvent => ({ at, kind: "trade", amount });

describe("equityPath (Q81, Q86)", () => {
  it("adds trades, lowers the whole path by a payout, restarts on a reset, ignores fees", () => {
    expect(equityPath(100_000, [t(1, 1000), { at: 2, kind: "fee", amount: 500 }, t(3, -2000)], 10)).toEqual([100_000, 101_000, 99_000]);
    // A $6,000 payout on $108,000 is not a drawdown: the peak drops with it.
    expect(equityPath(100_000, [t(1, 8000), { at: 2, kind: "payout", amount: 6000 }], 10)).toEqual([94_000, 102_000]);
    expect(equityPath(100_000, [t(1, -3000), { at: 2, kind: "reset", amount: 0 }, t(3, 500)], 10)).toEqual([100_000, 100_500]);
  });

  it("only what happened before the trade opened", () => {
    expect(equityPath(100_000, [t(1, 1000), t(5, 1000)], 5)).toEqual([100_000, 101_000]);
  });
});

describe("reducedRiskAt (Q87: realised equity; risk_management §3)", () => {
  it("exactly −5.00% cuts; above it doesn't; the rule off never cuts", () => {
    expect(reducedRiskAt(100_000, [t(1, -5000)], 10, RULE)).toBe(true);
    expect(reducedRiskAt(100_000, [t(1, -4999)], 10, RULE)).toBe(false);
    expect(reducedRiskAt(100_000, [t(1, -5000)], 10, null)).toBe(false);
  });

  it("half the deepest drop recovered restores", () => {
    expect(reducedRiskAt(100_000, [t(1, -6000), t(2, 3000)], 10, RULE)).toBe(false);
    expect(reducedRiskAt(100_000, [t(1, -6000), t(2, 2999)], 10, RULE)).toBe(true);
  });

  it("a payout never reads as a drawdown (Q86)", () => {
    expect(reducedRiskAt(100_000, [t(1, 8000), { at: 2, kind: "payout", amount: 6000 }], 10, RULE)).toBe(false);
  });
});

describe("equityEventsOf (the size helper's drawdown cut, Q59)", () => {
  it("turns ledger steps back into trades, payouts and resets, so the cut reads the same path", () => {
    const steps = [
      { at: 1, kind: "trade" as const, balance: 104_000 },
      { at: 2, kind: "payout" as const, balance: 101_000 },
      { at: 3, kind: "trade" as const, balance: 95_000 },
      { at: 4, kind: "reset" as const, balance: 100_000 },
    ];
    expect(equityEventsOf(100_000, steps)).toEqual([
      { at: 1, kind: "trade", amount: 4_000 },
      { at: 2, kind: "payout", amount: 3_000 },
      { at: 3, kind: "trade", amount: -6_000 },
      { at: 4, kind: "reset", amount: 0 },
    ]);
    // Before the reset: peak 104,000 lowered to 101,000 by the payout, then 95,000 is −5.9%: cut.
    expect(reducedRiskAt(100_000, equityEventsOf(100_000, steps.slice(0, 3)), 10, RULE)).toBe(true);
    expect(reducedRiskAt(100_000, equityEventsOf(100_000, steps), 10, RULE)).toBe(false);
  });
});
