import { describe, expect, it } from "vitest";
import { accountLedger, balanceAtStep, ledgerSteps, type LedgerInput } from "./ledger";

const at = (iso: string) => new Date(iso);
const input: LedgerInput = {
  start: 100_000,
  trades: [
    { tradeType: "live", closedAt: at("2026-11-02T10:00:00Z"), net: 1_000 },
    { tradeType: "live", closedAt: at("2026-11-04T10:00:00Z"), net: -500 },
    { tradeType: "missed", closedAt: null, net: null },
    { tradeType: "live", closedAt: at("2026-11-10T10:00:00Z"), net: 200 },
  ],
  transactions: [
    { kind: "payout", amount: 300, date: "2026-11-03" },
    { kind: "fee", amount: 99, date: "2026-11-03" },
    { kind: "reset", amount: 0, date: "2026-11-06" },
  ],
  now: at("2026-11-20T00:00:00Z"),
  timeZone: "Europe/London",
  dayReset: null,
};

describe("ledger steps (5B-ii): the balance at any instant, computed once", () => {
  const steps = ledgerSteps(input);

  it("walks trades, payouts and resets as accountLedger does; fees never move it (Q81)", () => {
    expect(steps.map((s) => [s.kind, s.balance])).toEqual([
      ["trade", 101_000],
      ["payout", 100_700],
      ["trade", 100_200],
      ["reset", 100_000],
      ["trade", 100_200],
    ]);
    expect(steps.at(-1)!.balance).toBe(accountLedger(input).balance);
  });

  it("looks up the balance at any instant", () => {
    expect(balanceAtStep(steps, 100_000, at("2026-11-01T00:00:00Z").getTime())).toBe(100_000);
    expect(balanceAtStep(steps, 100_000, at("2026-11-02T10:00:00Z").getTime())).toBe(101_000);
    expect(balanceAtStep(steps, 100_000, at("2026-11-02T09:59:59Z").getTime())).toBe(100_000);
    expect(balanceAtStep(steps, 100_000, at("2026-11-05T00:00:00Z").getTime())).toBe(100_200);
    expect(balanceAtStep(steps, 100_000, at("2026-11-08T00:00:00Z").getTime())).toBe(100_000);
  });

  it("agrees with accountLedger at every instant", () => {
    for (const iso of ["2026-11-02T12:00:00Z", "2026-11-03T12:00:00Z", "2026-11-07T12:00:00Z", "2026-11-11T12:00:00Z"])
      expect(balanceAtStep(steps, 100_000, at(iso).getTime())).toBe(accountLedger({ ...input, now: at(iso) }).balance);
  });
});
