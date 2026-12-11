/**
 * The Dashboard's KPI row from the selected accounts' closed live trades (Phase 4B-iii-a), through
 * core's result rules with nullable R. Pure, so it is tested on hand-worked trades.
 *
 * - Each trade's result uses its own account's breakeven threshold (as `trades.result` is stored).
 * - A day's result is its summed net R across the selected accounts (Q46), against the threshold the
 *   accounts share, or the default ±0.1R when they differ.
 * - Money adds up only when every selected account has the same currency (Q93).
 * - A trade with no R counts in the trade count and in money only.
 * - % is net money ÷ the accounts' summed base balance (the Dashboard's starting balance), so it
 *   needs one currency too; pips are gross and add up across every trade.
 */
import { DEFAULT_BREAKEVEN_R, dayResult, expectancyR, resultCounts, type StatTrade } from "@chartemis/core";
import type { KpiFigures } from "@/components/dashboard/live-kpis";
import type { Currency } from "@/lib/accounts/model";

export interface KpiAccount {
  readonly currency: Currency;
  readonly breakevenR: number;
  /** The balance the % view divides by (Q94, Q96: the base balance). */
  readonly startBalance: number;
  readonly trades: readonly (Pick<StatTrade, "r" | "net"> & { readonly day: string; readonly pips: number })[];
}

export function kpiFigures(accounts: readonly KpiAccount[]): KpiFigures {
  const currencies = new Set(accounts.map((a) => a.currency));
  const thresholds = new Set(accounts.map((a) => a.breakevenR));
  const dayThreshold = thresholds.size === 1 ? [...thresholds][0]! : DEFAULT_BREAKEVEN_R;
  // Each trade carries its own account's breakeven, as `trades.result` is stored (core `resultCounts`).
  const rows = accounts.flatMap((a) => a.trades.map((t) => ({ ...t, breakevenR: a.breakevenR })));
  const c = resultCounts(rows);
  const oneCurrency = currencies.size === 1 && rows.length > 0;
  const netMoney = oneCurrency ? rows.reduce((s, t) => s + t.net, 0) : null;
  const start = accounts.reduce((s, a) => s + a.startBalance, 0);
  const byDay = new Map<string, (number | null)[]>();
  for (const t of rows) byDay.set(t.day, [...(byDay.get(t.day) ?? []), t.r]);
  const days = [...byDay.values()].map((rs) => dayResult(rs, dayThreshold)).filter((r) => r !== null);
  return {
    trades: rows.length,
    withR: c.withR,
    netR: c.netR,
    netMoney,
    netPct: netMoney !== null && start > 0 ? (netMoney / start) * 100 : null,
    grossPips: rows.length ? rows.reduce((s, t) => s + t.pips, 0) : null,
    currency: currencies.size === 1 ? [...currencies][0]! : null,
    winRatePct: c.winRatePct,
    wins: c.wins,
    breakevens: c.breakevens,
    losses: c.losses,
    profitFactor: c.profitFactor,
    grossWinR: c.wonR,
    grossLossR: c.lostR,
    expectancyR: expectancyR(rows.map((t) => t.r)).value,
    dayWinPct: days.length ? (days.filter((d) => d === "win").length / days.length) * 100 : null,
    days: days.length,
    dayWins: days.filter((d) => d === "win").length,
    dayBreakevens: days.filter((d) => d === "breakeven").length,
    dayLosses: days.filter((d) => d === "loss").length,
    dayBreakevenR: dayThreshold,
    avgWinR: c.avgWinR,
    avgLossR: c.avgLossR,
  };
}
