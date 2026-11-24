import { describe, expect, it } from "vitest";
import { challengeView } from "./challenge";
import { emptyAccount, newDailyLoss, type AccountForm } from "./model";
import { propTotals, validatePropTransaction } from "./prop";
import { parseSelection, resolveSelection, selectionLabel, serializeSelection } from "./selection";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const account = (n: number, patch: Partial<AccountForm> = {}): AccountForm => ({
  ...emptyAccount(id(99), id(98)),
  id: id(n),
  name: `Account ${n}`,
  initialBalance: 100_000,
  baseBalance: 100_000,
  startDate: "2026-11-02",
  ...patch,
});

describe("account selection (Phase 2C)", () => {
  const usd = account(1);
  const gbp = account(2, { currency: "GBP" });
  const old = account(3, { status: "archived" });
  const all = [usd, gbp, old];

  it("reads the cookie strictly", () => {
    expect(parseSelection(undefined)).toBe("all");
    expect(parseSelection("all")).toBe("all");
    expect(parseSelection(`${id(1)},${id(1)},not-a-uuid`)).toEqual([id(1)]);
    expect(parseSelection("junk")).toBe("all");
    expect(serializeSelection([id(1), id(2)])).toBe(`${id(1)},${id(2)}`);
  });

  it("all shows the active accounts only", () => {
    const s = resolveSelection(all, "all");
    expect(s.accounts.map((a) => a.id)).toEqual([id(1), id(2)]);
    expect(s.currency).toBe("mixed");
    expect(selectionLabel(s)).toBe("All accounts");
  });

  it("an archived account counts only when chosen", () => {
    expect(resolveSelection(all, [id(3)]).accounts.map((a) => a.id)).toEqual([id(3)]);
  });

  it("ids that aren't the user's select nothing, so all active accounts show", () => {
    const s = resolveSelection(all, [id(42)]);
    expect(s.all).toBe(true);
    expect(s.accounts).toHaveLength(2);
  });

  it("one currency, mixed, or none (Q93)", () => {
    expect(resolveSelection(all, [id(1)]).currency).toBe("USD");
    expect(resolveSelection(all, [id(1), id(2)]).currency).toBe("mixed");
    expect(resolveSelection([], "all").currency).toBeNull();
    expect(selectionLabel(resolveSelection(all, [id(1), id(2)]))).toBe("2 accounts");
    expect(selectionLabel(resolveSelection(all, [id(2)]))).toBe("Account 2");
  });
});

describe("challenge widget (Q94)", () => {
  const now = new Date("2026-11-24T10:00:00Z");
  const ftmo = account(1, {
    rules: { dailyLoss: newDailyLoss(), maxLoss: { mode: "pct", value: 10, kind: "static" }, profitTarget: { mode: "pct", value: 10 }, minTradingDays: 4 },
  });
  const day = (a: AccountForm, balance: number, dayStartBalance = balance, tradingDays = 0) => challengeView({ account: a, balance, equity: balance, dayStartBalance, highestBalance: balance, tradingDays, now });

  it("day one: limits from the initial balance, 0 of 4 days", () => {
    const v = day(ftmo, 100_000);
    expect(v.target).toEqual({ start: 100_000, balance: 110_000, progress: 0, reached: false });
    expect(v.daily).toMatchObject({ state: "clear", floor: 95_000, room: 5_000, resetZone: "Europe/Prague", firmDay: "2026-11-24" });
    expect(v.maxLoss).toMatchObject({ state: "clear", floor: 90_000, room: 10_000 });
    expect(v.tradingDays).toEqual({ done: 0, minimum: 4, met: false });
  });

  it("the FTMO hand checks: $102,000 at midnight gives a $97,000 floor; base 125k gives $6,250", () => {
    expect(day(ftmo, 101_000, 102_000).daily).toMatchObject({ floor: 97_000, room: 4_000 });
    const scaled = { ...ftmo, baseBalance: 125_000 };
    expect(day(scaled, 125_000).daily).toMatchObject({ floor: 118_750, room: 6_250 });
  });

  it("the fixture month: target passed, days met", () => {
    const v = day(ftmo, 110_554.45, 110_554.45, 12);
    expect(v.target?.reached).toBe(true);
    expect(v.target?.progress).toBeCloseTo(1.055445);
    expect(v.tradingDays).toEqual({ done: 12, minimum: 4, met: true });
  });

  it("exactly on a floor is hit (Q85)", () => {
    expect(day(ftmo, 95_000, 100_000).daily?.state).toBe("hit");
    expect(day(ftmo, 95_000.01, 100_000).daily?.state).toBe("clear");
  });

  it("equity-based floors say they need live equity", () => {
    const equity = { ...ftmo, rules: { dailyLoss: { ...newDailyLoss(), basis: "higher_of_balance_or_equity" as const }, maxLoss: { mode: "pct" as const, value: 10, kind: "trailing" as const, trailingBase: "highest_equity" as const } } };
    const v = day(equity, 100_000);
    expect(v.daily).toMatchObject({ state: "needs-equity", floor: null, room: null });
    expect(v.maxLoss).toMatchObject({ state: "needs-equity", floor: null });
  });

  it("a fixed loss limit above a lowered base is reported, not thrown", () => {
    const lowered = { ...ftmo, baseBalance: 4_000, rules: { maxLoss: { mode: "amount" as const, value: 5_000, kind: "static" as const } } };
    expect(day(lowered, 4_000).maxLoss?.state).toBe("limit-above-base");
  });

  it("a trailing balance floor follows the highest balance", () => {
    const trailing = { ...ftmo, rules: { maxLoss: { mode: "pct" as const, value: 10, kind: "trailing" as const, trailingBase: "highest_balance" as const } } };
    const v = challengeView({ account: trailing, balance: 104_000, equity: 104_000, dayStartBalance: 104_000, highestBalance: 108_000, tradingDays: 3, now });
    expect(v.maxLoss).toMatchObject({ floor: 98_000, room: 6_000 });
  });

  it("Q96: a scaled account is measured from its base, so day one is clear and 0% to target", () => {
    const up = { ...ftmo, initialBalance: 100_000, baseBalance: 125_000 };
    const v = day(up, up.baseBalance);
    expect(v.maxLoss).toMatchObject({ state: "clear", floor: 112_500, room: 12_500 });
    expect(v.target).toMatchObject({ progress: 0, reached: false });
    const down = { ...ftmo, initialBalance: 100_000, baseBalance: 50_000 };
    expect(day(down, down.baseBalance).target?.reached).toBe(false);
  });

  it("an account with no firm limits has no widget", () => {
    expect(day(account(5), 100_000).empty).toBe(true);
  });
});

describe("fees, resets and payouts (Q95)", () => {
  it("totals each kind and the net, in whole cents", () => {
    expect(
      propTotals([
        { kind: "fee", amount: 540 },
        { kind: "reset", amount: 0.1 },
        { kind: "reset", amount: 0.2 },
        { kind: "payout", amount: 4_000 },
      ]),
    ).toEqual({ fee: 540, reset: 0.3, payout: 4_000, net: 3_459.7 });
    expect(propTotals([])).toEqual({ fee: 0, reset: 0, payout: 0, net: 0 });
  });

  it("checks each entry", () => {
    const ok = { kind: "fee" as const, amount: 540, occurredOn: "2026-11-02", note: "" };
    expect(validatePropTransaction(ok)).toEqual([]);
    expect(validatePropTransaction({ ...ok, amount: 0 })[0]?.field).toBe("amount");
    expect(validatePropTransaction({ ...ok, amount: 1.234 })[0]?.field).toBe("amount");
    expect(validatePropTransaction({ ...ok, occurredOn: "2026-02-30" })[0]?.field).toBe("date");
    expect(validatePropTransaction({ ...ok, note: "x".repeat(501) })[0]?.field).toBe("note");
    expect(validatePropTransaction({ ...ok, kind: "bonus" as never })[0]?.field).toBe("kind");
  });
});
