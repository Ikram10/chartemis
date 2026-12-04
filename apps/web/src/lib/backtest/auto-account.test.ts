import { describe, expect, it } from "vitest";
import { autoAccount, autoAccountName, usualCurrency } from "./auto-account";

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
});
