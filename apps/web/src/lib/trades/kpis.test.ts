import { accountLedger } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { kpiFigures } from "./kpis";

/**
 * Phase 4 exit: "totals match a hand calculation on 10 trades". Ten hand-written trades on one USD
 * account (UK time, November so UTC), a fee and a payout. Every expected figure below is worked out
 * by hand in the comments, not by the code under test.
 */
const T: { r: number | null; net: number; day: string; hour: number }[] = [
  { r: 2.0, net: 2000, day: "2026-11-02", hour: 10 },
  { r: -1.05, net: -1050, day: "2026-11-02", hour: 11 },
  { r: 0.05, net: 50, day: "2026-11-03", hour: 10 }, // breakeven (±0.1R)
  { r: -1.05, net: -1050, day: "2026-11-04", hour: 10 },
  { r: null, net: 300, day: "2026-11-04", hour: 11 }, // No stop: money only
  { r: 3.0, net: 3000, day: "2026-11-05", hour: 10 },
  { r: -0.08, net: -80, day: "2026-11-06", hour: 10 }, // breakeven
  { r: 1.5, net: 1500, day: "2026-11-09", hour: 10 },
  { r: -1.05, net: -1050, day: "2026-11-10", hour: 10 },
  { r: 0.5, net: 500, day: "2026-11-10", hour: 11 },
];
// Gross pips are net ÷ 100 here, just to check they add up.
const trades = T.map(({ r, net, day }) => ({ r, net, day, pips: net / 100 }));

describe("Dashboard figures on 10 hand-worked trades", () => {
  it("KPI row", () => {
    const k = kpiFigures([{ currency: "USD", breakevenR: 0.1, startBalance: 100_000, trades }]);
    // 10 trades, 9 with R. Wins 2.00 + 3.00 + 1.50 + 0.50 = 7.00R (4); losses 3 × −1.05 = −3.15R (3); breakevens 2.
    expect(k).toMatchObject({ trades: 10, withR: 9, wins: 4, breakevens: 2, losses: 3, currency: "USD", days: 7 });
    // Net R = 7.00 − 3.15 + 0.05 − 0.08 = 3.82R. Net $ = 2000 − 1050 + 50 − 1050 + 300 + 3000 − 80 + 1500 − 1050 + 500 = 4,120.
    expect(k.netR).toBeCloseTo(3.82, 10);
    expect(k.netMoney).toBeCloseTo(4120, 10);
    // % = 4,120 ÷ 100,000 = 4.12%. Gross pips = 4,120 ÷ 100 = 41.2.
    expect(k.netPct).toBeCloseTo(4.12, 10);
    expect(k.grossPips).toBeCloseTo(41.2, 10);
    // Profit factor's caption: +7.00R won, 3.15R lost.
    expect(k.grossWinR).toBeCloseTo(7, 10);
    expect(k.grossLossR).toBeCloseTo(3.15, 10);
    // Expectancy = sum(net R) ÷ trades with R = 3.82 ÷ 9 = 0.4244R (breakevens included, No stop left out).
    expect(k.expectancyR).toBeCloseTo(3.82 / 9, 10);
    // Win rate 4 of 9 = 44.44%. Profit factor 7.00 ÷ 3.15 = 2.2222.
    expect(k.winRatePct).toBeCloseTo((4 / 9) * 100, 10);
    expect(k.profitFactor).toBeCloseTo(7 / 3.15, 10);
    // Average win 7.00 ÷ 4 = 1.75R; average loss −1.05R.
    expect(k.avgWinR).toBeCloseTo(1.75, 10);
    expect(k.avgLossR).toBeCloseTo(-1.05, 10);
    // Days: 2 Nov +0.95 W · 3 Nov +0.05 BE · 4 Nov −1.05 L (no-stop trade left out) · 5 Nov W · 6 Nov −0.08 BE · 9 Nov W · 10 Nov −0.55 L.
    // 3 winning days of 7 = 42.86%.
    expect(k.dayWinPct).toBeCloseTo((3 / 7) * 100, 10);
    expect(k).toMatchObject({ dayWins: 3, dayBreakevens: 2, dayLosses: 2 });
  });

  it("ledger: balance, peak, day start and trading days (Q81, Q86)", () => {
    const l = accountLedger({
      start: 100_000,
      trades: T.map(({ net, day, hour }) => ({ tradeType: "live" as const, closedAt: new Date(`${day}T${String(hour).padStart(2, "0")}:00:00Z`), net })),
      transactions: [
        { kind: "fee", amount: 500, date: "2026-11-01" },
        { kind: "payout", amount: 2000, date: "2026-11-08" },
      ],
      now: new Date("2026-11-10T18:00:00Z"),
      timeZone: "Europe/London",
      dayReset: null,
    });
    // Balance = 100,000 + 4,120 − 2,000 payout = 102,120 (the fee changes nothing).
    // Peak: 103,250 after 5 Nov, lowered by the payout to 101,250, then 102,670 after 9 Nov.
    // Day start (10 Nov) = 102,670. Trading days: 2, 3, 4, 5, 6, 9, 10 Nov = 7.
    expect(l).toMatchObject({ balance: 102_120, peak: 102_670, dayStartBalance: 102_670, tradingDays: 7, trades: 10, sinceReset: null });
  });

  it("no money across currencies (Q93); a set with no R says so, never 0R", () => {
    const mixed = kpiFigures([
      { currency: "USD", breakevenR: 0.1, startBalance: 100_000, trades },
      { currency: "GBP", breakevenR: 0.1, startBalance: 50_000, trades: [{ r: 1, net: 800, day: "2026-11-02", pips: 10 }] },
    ]);
    expect(mixed).toMatchObject({ netMoney: null, netPct: null, currency: null, trades: 11, withR: 10 });
    expect(mixed.grossPips).toBeCloseTo(51.2, 10);
    const noR = kpiFigures([{ currency: "USD", breakevenR: 0.1, startBalance: 100_000, trades: [{ r: null, net: 300, day: "2026-11-04", pips: 3 }] }]);
    expect(noR).toMatchObject({ netR: null, expectancyR: null, winRatePct: null, profitFactor: null, dayWinPct: null, avgWinR: null, avgLossR: null, netMoney: 300 });
  });

  it("each trade's result uses its own account's breakeven threshold", () => {
    const k = kpiFigures([{ currency: "USD", breakevenR: 0.0, startBalance: 100_000, trades: [{ r: 0.05, net: 50, day: "2026-11-03", pips: 0.5 }] }]);
    expect(k).toMatchObject({ wins: 1, breakevens: 0 });
  });
});
