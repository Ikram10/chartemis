import { describe, expect, it } from "vitest";
import { LAB_ENTRY_CONTEXT } from "@/lab/trade-entry";
import { deriveTradeForm, EMPTY_FORM, sessionFor, type EntryContext } from "./entry-context";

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
