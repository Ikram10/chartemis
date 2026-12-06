import { describe, expect, it } from "vitest";
import { neighbourScope } from "@/lib/trades/neighbours";
import { emptyAccount, type AccountForm } from "./model";
import { backtestTypeIds, isBacktestType, liveAccountsOf, resolveSelection } from "./selection";

/** V1.2 P0-1 (Ikram, 6 Dec 2026): the header's selection never holds a backtest account. */

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const LIVE_TYPE = id(90);
const BACKTEST_FLAG = id(91);
const BACKTEST_CATEGORY = id(92);
const types = [
  { id: LIVE_TYPE, isBacktest: false, category: "prop_challenge" },
  { id: BACKTEST_FLAG, isBacktest: true, category: "custom" },
  { id: BACKTEST_CATEGORY, isBacktest: false, category: "backtest" },
];
const account = (n: number, typeId: string, patch: Partial<AccountForm> = {}): AccountForm => ({
  ...emptyAccount(id(99), typeId),
  id: id(n),
  name: `Account ${n}`,
  initialBalance: 100_000,
  baseBalance: 100_000,
  startDate: "2026-11-02",
  ...patch,
});

const live = account(1, LIVE_TYPE);
const liveArchived = account(2, LIVE_TYPE, { status: "archived" });
const backtestByFlag = account(3, BACKTEST_FLAG);
const backtestByCategory = account(4, BACKTEST_CATEGORY, { currency: "GBP" });
const all = [live, liveArchived, backtestByFlag, backtestByCategory];

describe("live accounts (V1.2 P0-1)", () => {
  it("a backtest type is one flagged backtest or in the backtest category", () => {
    expect(types.map(isBacktestType)).toEqual([false, true, true]);
    expect([...backtestTypeIds(types)].sort()).toEqual([BACKTEST_FLAG, BACKTEST_CATEGORY].sort());
  });

  it("drops both kinds of backtest account and keeps archived live ones", () => {
    expect(liveAccountsOf(all, types).map((a) => a.id)).toEqual([live.id, liveArchived.id]);
  });

  it("an account whose type can't be found is left out (fails closed)", () => {
    expect(liveAccountsOf([account(5, id(93))], types)).toEqual([]);
  });

  it("All accounts is the active live accounts only, so a backtest currency never makes it mixed", () => {
    const s = resolveSelection(liveAccountsOf(all, types), "all");
    expect(s.all).toBe(true);
    expect(s.accounts.map((a) => a.id)).toEqual([live.id]);
    expect(s.currency).toBe("USD");
  });

  it("a cookie naming only backtest accounts reads as All accounts", () => {
    const s = resolveSelection(liveAccountsOf(all, types), [backtestByFlag.id, backtestByCategory.id]);
    expect(s.all).toBe(true);
    expect(s.accounts.map((a) => a.id)).toEqual([live.id]);
  });

  it("a cookie mixing live and backtest ids keeps the live ones, an archived live one included", () => {
    const s = resolveSelection(liveAccountsOf(all, types), [backtestByFlag.id, liveArchived.id]);
    expect(s.all).toBe(false);
    expect(s.accounts.map((a) => a.id)).toEqual([liveArchived.id]);
  });
});

describe("a trade page's Older / Newer (V1.2 P0-1)", () => {
  const selected = [id(1), id(2)];

  it("a session's trade stays within its session", () => {
    expect(neighbourScope({ account_id: id(3), backtest_session_id: id(50) }, selected)).toEqual({ accountIds: [id(3)], sessionId: id(50) });
  });

  it("a live trade in the selection walks the selection, never a session", () => {
    expect(neighbourScope({ account_id: id(2), backtest_session_id: null }, selected)).toEqual({ accountIds: selected, sessionId: null });
  });

  it("a backtest trade saved before sessions walks its own account's trades in no session", () => {
    expect(neighbourScope({ account_id: id(3), backtest_session_id: null }, selected)).toEqual({ accountIds: [id(3)], sessionId: null });
  });

  it("a live trade outside the selection walks its own account", () => {
    expect(neighbourScope({ account_id: id(7), backtest_session_id: null }, selected)).toEqual({ accountIds: [id(7)], sessionId: null });
  });
});
