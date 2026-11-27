import { describe, expect, it } from "vitest";
import { accountLedger, type LedgerTrade } from "./ledger";

const UK = "Europe/London";
const at = (iso: string) => new Date(iso);
const live = (closedAt: string, net: number): LedgerTrade => ({ tradeType: "live", closedAt: at(closedAt), net });
const base = { start: 100_000, timeZone: UK, dayReset: null, now: at("2026-11-20T12:00:00Z") };

describe("accountLedger (Q81, Q86)", () => {
  it("balance = start + net of closed live trades; missed, sample and future trades are left out", () => {
    const l = accountLedger({
      ...base,
      trades: [live("2026-11-18T10:00:00Z", 1950), live("2026-11-19T10:00:00Z", -1050), { tradeType: "missed", closedAt: null, net: null }, { tradeType: "sample", closedAt: at("2026-11-19T11:00:00Z"), net: 500 }, live("2026-11-21T10:00:00Z", 999)],
      transactions: [],
    });
    expect(l).toMatchObject({ balance: 100_900, peak: 101_950, tradingDays: 2, trades: 2, sinceReset: null });
  });

  it("fees never change the balance; a payout lowers both the balance and the peak (no drawdown from a withdrawal)", () => {
    const l = accountLedger({
      ...base,
      trades: [live("2026-11-10T10:00:00Z", 8000)],
      transactions: [
        { kind: "fee", amount: 540, date: "2026-11-01" },
        { kind: "payout", amount: 6000, date: "2026-11-15" },
      ],
    });
    expect(l.balance).toBe(102_000);
    expect(l.peak).toBe(102_000);
    // $6,000 on $108,000 would have read as −5.56% without Q86.
    expect((l.balance - l.peak) / l.peak).toBe(0);
  });

  it("a reset starts again at the start balance: earlier trades no longer count toward the balance, peak or trading days", () => {
    const l = accountLedger({
      ...base,
      trades: [live("2026-11-03T10:00:00Z", -9000), live("2026-11-04T10:00:00Z", -500), live("2026-11-18T10:00:00Z", 700)],
      transactions: [{ kind: "reset", amount: 99, date: "2026-11-10" }],
    });
    expect(l).toMatchObject({ balance: 100_700, peak: 100_700, tradingDays: 1, trades: 1 });
    expect(l.sinceReset?.toISOString()).toBe("2026-11-10T00:00:00.000Z");
  });

  it("a transaction counts at the start of its day, before that day's trades", () => {
    const l = accountLedger({ ...base, trades: [live("2026-11-15T09:00:00Z", 500)], transactions: [{ kind: "reset", amount: 99, date: "2026-11-15" }] });
    expect(l.balance).toBe(100_500);
  });

  it("the day start: midnight in the user's zone, or the firm's reset time and zone", () => {
    const trades = [live("2026-11-19T23:30:00Z", 300), live("2026-11-20T08:00:00Z", -200)];
    expect(accountLedger({ ...base, trades, transactions: [] }).dayStartBalance).toBe(100_300);
    // FTMO resets at 00:00 Prague (UTC+1 in November): 23:30 UTC on 19 Nov is 00:30 on 20 Nov there.
    const prague = accountLedger({ ...base, trades, transactions: [], dayReset: { time: "00:00", zone: "Europe/Prague" } });
    expect(prague.dayStartBalance).toBe(100_000);
    expect(prague.tradingDays).toBe(1);
  });

  it("with no event today, the day start is the balance", () => {
    expect(accountLedger({ ...base, trades: [live("2026-11-18T10:00:00Z", 400)], transactions: [] }).dayStartBalance).toBe(100_400);
  });

  it("refuses a start of 0, a bad date and a non-positive payout", () => {
    expect(() => accountLedger({ ...base, start: 0, trades: [], transactions: [] })).toThrow(RangeError);
    expect(() => accountLedger({ ...base, trades: [], transactions: [{ kind: "payout", amount: 1, date: "15/11/2026" }] })).toThrow(RangeError);
    expect(() => accountLedger({ ...base, trades: [], transactions: [{ kind: "payout", amount: 0, date: "2026-11-15" }] })).toThrow(RangeError);
  });
});
