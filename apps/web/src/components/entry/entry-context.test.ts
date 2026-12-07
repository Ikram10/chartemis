import { describe, expect, it } from "vitest";
import { LAB_ENTRY_CONTEXT } from "@/lab/trade-entry";
import { costsApplied, deriveTradeForm, EMPTY_FORM, sessionFor, type EntryContext, type Fill } from "./entry-context";

/** Q181 on Add trade: a backtest account's trade needs one of that account's open sessions. */
const CTX: EntryContext = {
  ...LAB_ENTRY_CONTEXT,
  accounts: [
    { id: "live", label: "Live", currency: "USD" },
    { id: "bt", label: "Backtest", currency: "USD", backtest: true },
    { id: "bt2", label: "Backtest 2", currency: "USD", backtest: true },
  ],
  sessions: [{ id: "s1", label: "Jan replay", accountId: "bt", modelId: "SLQ" }],
};

describe("the session on Add trade (Phase 6B)", () => {
  it("lists Session as missing on a backtest account until one of its sessions is chosen", () => {
    expect(deriveTradeForm({ ...EMPTY_FORM, accountId: "bt" }, CTX).missing).toContain("Session");
    expect(deriveTradeForm({ ...EMPTY_FORM, accountId: "bt", backtestSessionId: "s1" }, CTX).missing).not.toContain("Session");
    // Another account's session doesn't count.
    expect(deriveTradeForm({ ...EMPTY_FORM, accountId: "bt2", backtestSessionId: "s1" }, CTX).missing).toContain("Session");
  });

  it("never asks for one on a live account", () => {
    expect(deriveTradeForm({ ...EMPTY_FORM, accountId: "live" }, CTX).missing).not.toContain("Session");
  });

  it("finds the form's session only on its own account", () => {
    expect(sessionFor({ accountId: "bt", backtestSessionId: "s1" }, CTX)?.modelId).toBe("SLQ");
    expect(sessionFor({ accountId: "bt2", backtestSessionId: "s1" }, CTX)).toBeNull();
    expect(sessionFor({ accountId: "bt", backtestSessionId: null }, CTX)).toBeNull();
  });
});

/** Apply costs (V1.2 P0-3): a total split over the exit fills by size, rounded cumulatively. */
describe("costsApplied", () => {
  const fill = (side: "Buy" | "Sell", lots: number, price = 1.1): Fill => ({ time: "2026-12-01T09:00", side, price, lots, commission: 0, fee: 0, swap: 0 });
  const withCost = (costPerLot: number): EntryContext => ({ ...CTX, sessions: [{ id: "s1", label: "Jan replay", accountId: "bt", modelId: "SLQ", costPerLot }] });
  const form = (fills: Fill[]) => ({ ...EMPTY_FORM, accountId: "bt", backtestSessionId: "s1", fills });
  const shares = (r: ReturnType<typeof costsApplied>) => r!.fills.map((f) => f.commission);
  const sum = (xs: number[]) => Math.round(xs.reduce((t, x) => t + x, 0) * 100) / 100;

  it("puts nothing on the entry and splits the total by exit size", () => {
    const r = costsApplied(form([fill("Buy", 3), fill("Sell", 1), fill("Sell", 2)]), withCost(5));
    expect(r?.source).toBe("session");
    expect(shares(r)).toEqual([0, 5, 10]);
  });

  it("never gives a negative share, and the shares add up to the total", () => {
    // Three equal thirds of $1.00: 0.33, 0.34 (0.67 − 0.33), 0.33.
    const r = costsApplied(form([fill("Buy", 3), fill("Sell", 1), fill("Sell", 1), fill("Sell", 1)]), withCost(1 / 3));
    expect(shares(r).every((x) => x >= 0)).toBe(true);
    expect(sum(shares(r))).toBe(1);
  });

  it("rounds the session total with core cents (half away from zero)", () => {
    expect(sum(shares(costsApplied(form([fill("Buy", 1), fill("Sell", 1)]), withCost(1.005))))).toBe(1.01);
    expect(sum(shares(costsApplied(form([fill("Buy", 2), fill("Sell", 2)]), withCost(0.0045))))).toBe(0.01);
  });

  it("gives nothing to apply until every exit has a size", () => {
    expect(costsApplied(form([fill("Buy", 1), { ...fill("Sell", 1), lots: null }]), withCost(5))).toBeNull();
  });
});
