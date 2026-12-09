import { describe, expect, it } from "vitest";
import { LAB_INSTANT } from "@/lab/challenge-data";
import { FTMO_ACCOUNT } from "@/lab/settings-data";
import { challengeView } from "./challenge";
import { newDailyLoss, type AccountForm } from "./model";
import { openAsks, parseOpenInput, readOpenCookie, type OpenEntry } from "./open-equity";

const AT = "2026-11-19T10:42:00.000Z";
const entry = (patch: Partial<OpenEntry> = {}): OpenEntry => ({ pnl: 0, at: AT, dayStartEquity: null, highestEquityToday: null, highestEquity: null, ...patch });

/** 100,000 base; daily 5% ($5,000) and max 10% ($10,000) of it. */
const account = (rules: AccountForm["rules"]): AccountForm => ({ ...FTMO_ACCOUNT, initialBalance: 100_000, baseBalance: 100_000, rules });
const daily = (basis: NonNullable<AccountForm["rules"]["dailyLoss"]>["basis"]) => ({ ...newDailyLoss(), mode: "pct" as const, value: 5, basis });
const MIXED = account({ dailyLoss: daily("higher_of_balance_or_equity"), maxLoss: { mode: "pct", value: 10, kind: "trailing", trailingBase: "highest_equity" } });

const view = (a: AccountForm, open: OpenEntry | null, balance = 100_000, dayStartBalance = balance, highestBalance = balance) =>
  challengeView({ account: a, balance, equity: balance, dayStartBalance, highestBalance, tradingDays: 1, now: LAB_INSTANT, maxRiskPct: 1, open });

describe("open P&L for equity-based limits (audit P0-5)", () => {
  it("asks only for what the account's rules measure from equity", () => {
    expect(openAsks(MIXED.rules)).toEqual(["dayStartEquity", "highestEquity"]);
    expect(openAsks(account({ dailyLoss: daily("trailing_equity") }).rules)).toEqual(["highestEquityToday"]);
    expect(openAsks(FTMO_ACCOUNT.rules)).toEqual([]);
  });

  it("needs live equity until open P&L is typed", () => {
    const v = view(MIXED, null);
    expect(v.daily?.state).toBe("needs-equity");
    expect(v.maxLoss?.state).toBe("needs-equity");
    expect(v.today).toBeNull();
  });

  it("places every floor from the balance plus the open P&L", () => {
    const v = view(MIXED, entry({ pnl: -1_200 }));
    // Higher of balance or equity at the reset: no position at the reset, so 100,000 − 5,000.
    expect(v.daily).toMatchObject({ state: "clear", floor: 95_000, room: 3_800, estimate: false });
    // Trailing the highest equity: at least 100,000 (the balance), so the room is an estimate.
    expect(v.maxLoss).toMatchObject({ state: "clear", floor: 90_000, room: 8_800, estimate: true });
    expect(v.today).toMatchObject({ money: 3_800, binding: "daily" });
    expect(v.today?.r).toBeCloseTo(3.8);
    expect(v.open).toEqual({ entry: entry({ pnl: -1_200 }), equity: 98_800 });
  });

  it("uses a typed equity at the reset and a typed high", () => {
    const v = view(MIXED, entry({ pnl: -1_200, dayStartEquity: 101_000, highestEquity: 104_000 }));
    expect(v.daily).toMatchObject({ floor: 96_000, room: 2_800 });
    expect(v.maxLoss).toMatchObject({ floor: 94_000, room: 4_800, estimate: false });
  });

  it("never takes a typed high below what is already known", () => {
    const v = view(MIXED, entry({ pnl: 500, highestEquity: 50_000 }), 100_000, 100_000, 103_000);
    expect(v.maxLoss).toMatchObject({ floor: 93_000, estimate: false });
  });

  it("trails today's high on a trailing daily loss", () => {
    const a = account({ dailyLoss: daily("trailing_equity") });
    expect(view(a, entry({ pnl: 500, highestEquityToday: 102_000 })).daily).toMatchObject({ floor: 97_000, room: 3_500, estimate: false });
    expect(view(a, entry({ pnl: 500 })).daily).toMatchObject({ floor: 95_500, room: 5_000, estimate: true });
  });

  it("is hit exactly on the floor (Q85)", () => {
    const v = view(account({ dailyLoss: daily("start_of_day_equity") }), entry({ pnl: -5_000 }));
    expect(v.daily).toMatchObject({ state: "hit", room: 0 });
  });

  it("is ignored on an account measured from the balance only", () => {
    const v = view(account(FTMO_ACCOUNT.rules), entry({ pnl: -4_000 }));
    expect(v.open).toBeNull();
    expect(v.openAsks).toEqual([]);
    expect(v.daily?.room).toBe(5_000);
  });
});

describe("typing open P&L", () => {
  it("reads signed amounts with thousands separators", () => {
    expect(parseOpenInput({ pnl: "−1,250.50" }, [])).toEqual({ ok: true, value: { pnl: -1250.5, dayStartEquity: null, highestEquityToday: null, highestEquity: null } });
    expect(parseOpenInput({ pnl: "0", highestEquity: "104000" }, ["highestEquity"])).toMatchObject({ ok: true, value: { highestEquity: 104_000 } });
  });

  it("refuses an empty or unreadable P&L and a non-positive equity", () => {
    expect(parseOpenInput({ pnl: "" }, [])).toMatchObject({ ok: false, field: "pnl" });
    expect(parseOpenInput({ pnl: "12abc" }, [])).toMatchObject({ ok: false, field: "pnl" });
    expect(parseOpenInput({ pnl: "1", dayStartEquity: "-5" }, ["dayStartEquity"])).toMatchObject({ ok: false, field: "dayStartEquity" });
    expect(parseOpenInput({ pnl: "1e20" }, [])).toMatchObject({ ok: false, field: "pnl" });
  });

  it("reads back only this user's entry for this firm day", () => {
    const raw = JSON.stringify({ user: "u1", day: "2026-11-19", ...entry({ pnl: -300 }) });
    expect(readOpenCookie(raw, "u1", "2026-11-19")).toEqual(entry({ pnl: -300 }));
    expect(readOpenCookie(raw, "u2", "2026-11-19")).toBeNull();
    expect(readOpenCookie(raw, "u1", "2026-11-20")).toBeNull();
    expect(readOpenCookie("{not json", "u1", "2026-11-19")).toBeNull();
    expect(readOpenCookie(JSON.stringify({ user: "u1", day: "2026-11-19", at: AT, pnl: "x" }), "u1", "2026-11-19")).toBeNull();
    // A time ahead of now would hide the entry's age.
    expect(readOpenCookie(raw, "u1", "2026-11-19", Date.parse(AT) - 5 * 60_000)).toBeNull();
  });
});
