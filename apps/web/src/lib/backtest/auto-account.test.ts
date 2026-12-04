import { describe, expect, it } from "vitest";
import { autoAccount, autoAccountFor, autoAccountName, usualCurrency } from "./auto-account";

describe("the backtest account New session makes (Q195)", () => {
  it("usual currency: the most common, the newest on a tie, USD with none", () => {
    expect(usualCurrency([])).toBe("USD");
    expect(usualCurrency([{ currency: "GBP" }, { currency: "GBP" }, { currency: "USD" }])).toBe("GBP");
    expect(
      usualCurrency([
        { currency: "EUR", createdAt: "2026-11-01T00:00:00Z" },
        { currency: "GBP", createdAt: "2026-11-20T00:00:00Z" },
      ]),
    ).toBe("GBP");
    expect(usualCurrency([{ currency: "JPY" }])).toBe("USD");
  });

  it("a name not taken by an active account, case ignored (Q84)", () => {
    expect(autoAccountName([])).toBe("Backtest");
    expect(autoAccountName(["FTMO 100k", "backtest"])).toBe("Backtest 2");
    expect(autoAccountName(["Backtest", "Backtest 2"])).toBe("Backtest 3");
  });

  it("labels the account with its balance and currency", () => {
    expect(autoAccount([], "GBP").label).toBe("Backtest · 100,000 GBP");
  });

  it("from all your accounts: the name among active ones, the currency of active live ones only", () => {
    const types = [
      { id: "live", isBacktest: false },
      { id: "bt", isBacktest: true },
    ];
    const accounts = [
      { name: "Backtest", status: "archived", typeId: "bt", currency: "EUR" },
      { name: "FTMO", status: "active", typeId: "live", currency: "GBP" },
      { name: "Old", status: "archived", typeId: "live", currency: "USD" },
    ];
    expect(autoAccountFor(accounts, types)).toMatchObject({ name: "Backtest", currency: "GBP" });
    expect(autoAccountFor([...accounts, { name: "backtest", status: "active", typeId: "live", currency: "GBP" }], types).name).toBe("Backtest 2");
  });
});
