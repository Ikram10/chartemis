import { describe, expect, it } from "vitest";
import { LAB_KPIS, LAB_LEDGER } from "./app-shell-trades";
import { grossIn, netIn } from "./dashboard-data";
import { FIXTURE_SUMMARY, FIXTURE_TRADES } from "./fixtures";

describe("the Dashboard's live maths on the fixture month reproduces fixtures.md", () => {
  it("KPIs: the Derived line", () => {
    expect(LAB_KPIS).toMatchObject({ trades: FIXTURE_SUMMARY.trades, withR: 12, wins: FIXTURE_SUMMARY.wins, breakevens: FIXTURE_SUMMARY.breakevens, losses: FIXTURE_SUMMARY.losses, currency: "USD", days: 12 });
    expect(LAB_KPIS.netR).toBeCloseTo(FIXTURE_SUMMARY.netR, 2);
    expect(LAB_KPIS.netMoney).toBeCloseTo(FIXTURE_SUMMARY.netUsd, 6);
    expect(Math.round(LAB_KPIS.winRatePct!)).toBe(FIXTURE_SUMMARY.winRatePct);
    expect(LAB_KPIS.profitFactor).toBeCloseTo(FIXTURE_SUMMARY.profitFactor, 2);
    expect(LAB_KPIS.avgWinR).toBeCloseTo(FIXTURE_SUMMARY.avgWinR, 2);
    expect(LAB_KPIS.avgLossR).toBeCloseTo(FIXTURE_SUMMARY.avgLossR, 2);
  });

  it("KPIs: %, gross pips and the profit factor caption match the lab Dashboard", () => {
    expect(LAB_KPIS.netPct).toBeCloseTo(netIn("percent"), 6);
    expect(LAB_KPIS.grossPips).toBeCloseTo(netIn("pips"), 6);
    expect(LAB_KPIS.grossWinR).toBeCloseTo(grossIn("r").profit, 6);
    expect(LAB_KPIS.grossLossR).toBeCloseTo(grossIn("r").loss, 6);
  });

  it("ledger: the end balance, and 19 Nov's day start is the balance after 18 Nov", () => {
    expect(LAB_LEDGER.balance).toBeCloseTo(FIXTURE_SUMMARY.endBalance, 6);
    expect(LAB_LEDGER.peak).toBeCloseTo(FIXTURE_SUMMARY.endBalance, 6);
    expect(LAB_LEDGER.dayStartBalance).toBeCloseTo(FIXTURE_TRADES.at(-2)!.balanceAfter, 6);
    expect(LAB_LEDGER.tradingDays).toBe(12);
  });
});
