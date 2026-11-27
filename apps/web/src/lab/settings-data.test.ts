import { describe, expect, it } from "vitest";
import { isBreakeven } from "@chartemis/core";
import { FIXTURE_SUMMARY, FIXTURE_TRADES } from "./fixtures";
import { TRADE_PAGES } from "./trade-page-data";
import {
  COMMISSION_RULES,
  commissionFor,
  currentBalance,
  EMPTY_ACCOUNT,
  FTMO_ACCOUNT,
  FTMO_SOURCE,
  importHistory,
  searchTags,
  TAG_ROWS,
  validateAccount,
  validateCommission,
} from "./settings-data";

describe("Settings (Ikram, 21 Nov 2026)", () => {
  it("the FTMO account is valid, its limits carry FTMO's terms as the source, and its balance is the Derived end balance", () => {
    expect(validateAccount(FTMO_ACCOUNT)).toEqual([]);
    expect(FTMO_ACCOUNT.rules.source).toBe(FTMO_SOURCE);
    expect(currentBalance(FTMO_ACCOUNT)).toBe(FIXTURE_SUMMARY.endBalance);
  });

  it("breakeven threshold ±0.1R matches core's default boundary", () => {
    expect(isBreakeven(0.1)).toBe(true);
    expect(isBreakeven(0.1, FTMO_ACCOUNT.breakevenR)).toBe(true);
    expect(isBreakeven(0.11, FTMO_ACCOUNT.breakevenR)).toBe(false);
    expect(isBreakeven(-0.1, FTMO_ACCOUNT.breakevenR)).toBe(true);
    expect(isBreakeven(-0.11, FTMO_ACCOUNT.breakevenR)).toBe(false);
  });

  it("an empty Add account form asks for name, balance and start date", () => {
    expect(validateAccount(EMPTY_ACCOUNT).map((i) => i.field)).toEqual(["name", "initialBalance", "startDate"]);
  });

  it("firm rules: 0% and 120% fail; a trailing max loss needs its base; a fixed loss above the base fails, a target above it warns", () => {
    const base = { ...FTMO_ACCOUNT };
    expect(validateAccount({ ...base, rules: { dailyLoss: { mode: "pct", value: 0, basis: "start_of_day_balance", resetTime: "00:00", resetZone: "Europe/London" } } })[0]!.level).toBe("error");
    expect(validateAccount({ ...base, rules: { profitTarget: { mode: "pct", value: 120 } } })[0]!.level).toBe("error");
    expect(validateAccount({ ...base, rules: { maxLoss: { mode: "pct", value: 6, kind: "trailing" } } })[0]!.field).toBe("maxLossTrail");
    expect(validateAccount({ ...base, rules: { maxLoss: { mode: "pct", value: 6, kind: "trailing", trailingBase: "highest_balance" } } })).toEqual([]);
    expect(validateAccount({ ...base, rules: { maxLoss: { mode: "amount", value: 200_000, kind: "static" } } })[0]!.level).toBe("error");
    expect(validateAccount({ ...base, rules: { profitTarget: { mode: "amount", value: 200_000 } } })[0]!.level).toBe("warning");
  });

  it("the $5-per-lot rule reproduces every fixture trade's commission", () => {
    for (const t of FIXTURE_TRADES) expect(commissionFor(COMMISSION_RULES[0]!, t.lots), t.day).toBe(t.commission);
    const perFill = { ...COMMISSION_RULES[0]!, mode: "per-execution" as const, commission: 3, fee: 0.5 };
    expect(commissionFor(perFill, 10, 3)).toBe(10.5);
    expect(validateCommission({ accountId: "", symbol: null, mode: "", commission: null, fee: null }).map((i) => i.field)).toEqual(["account", "mode", "commission", "fee"]);
  });

  it("Used counts add up to the tags on the trades, and search filters by name and description", () => {
    // Model is a field of the trade, not a library tag (3R), so it has no Used row.
    const total = TRADE_PAGES.reduce((s, p) => s + p.tags.filter((t) => t.category !== "model").length, 0);
    expect(TAG_ROWS.reduce((s, r) => s + (r.used ?? 0), 0)).toBe(total);
    expect(searchTags("sweep asia", "setups").every((r) => r.category === "setups" && r.value.includes("sweep asia"))).toBe(true);
  });

  it("import history shows the two lab samples: 12 new with 6 needing a stop, then 1 new and 11 skipped", () => {
    const [later, first] = importHistory();
    expect([first!.added, first!.needsStop]).toEqual([12, 6]);
    expect([later!.added, later!.skipped]).toEqual([1, 11]);
  });
});
