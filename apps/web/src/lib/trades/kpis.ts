/**
 * The Dashboard's KPI row from the selected accounts' closed live trades (Phase 4B-iii-a), through
 * core's result rules with nullable R. Pure, so it is tested on hand-worked trades.
 *
 * - Each trade's result uses its own account's breakeven threshold (as `trades.result` is stored).
 * - A day's result is its summed net R across the selected accounts (Q46), against the threshold the
 *   accounts share, or the default ±0.1R when they differ.
 * - Money adds up only when every selected account has the same currency (Q93).
 * - A trade with no R counts in the trade count and in money only.
 */
import { DEFAULT_BREAKEVEN_R, dayResult, tradeResult, type StatTrade } from "@chartemis/core";
import type { KpiFigures } from "@/components/dashboard/live-kpis";
import type { Currency } from "@/lib/accounts/model";

export interface KpiAccount {
  readonly currency: Currency;
  readonly breakevenR: number;
  readonly trades: readonly (Pick<StatTrade, "r" | "net"> & { readonly day: string })[];
}

const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function kpiFigures(accounts: readonly KpiAccount[]): KpiFigures {
  const currencies = new Set(accounts.map((a) => a.currency));
  const thresholds = new Set(accounts.map((a) => a.breakevenR));
  const dayThreshold = thresholds.size === 1 ? [...thresholds][0]! : DEFAULT_BREAKEVEN_R;
  const rows = accounts.flatMap((a) => a.trades.map((t) => ({ ...t, result: tradeResult(t.r, a.breakevenR) })));
  const withR = rows.filter((t) => t.result !== null);
  const rOf = (want: "win" | "breakeven" | "loss") => withR.filter((t) => t.result === want).map((t) => t.r!);
  const wins = rOf("win");
  const losses = rOf("loss");
  const lost = Math.abs(losses.reduce((a, b) => a + b, 0));
  const byDay = new Map<string, (number | null)[]>();
  for (const t of rows) byDay.set(t.day, [...(byDay.get(t.day) ?? []), t.r]);
  const days = [...byDay.values()].map((rs) => dayResult(rs, dayThreshold)).filter((r) => r !== null);
  return {
    trades: rows.length,
    withR: withR.length,
    netR: withR.length ? withR.reduce((s, t) => s + t.r!, 0) : null,
    netMoney: currencies.size === 1 && rows.length ? rows.reduce((s, t) => s + t.net, 0) : null,
    currency: currencies.size === 1 ? [...currencies][0]! : null,
    winRatePct: withR.length ? (wins.length / withR.length) * 100 : null,
    wins: wins.length,
    breakevens: rOf("breakeven").length,
    losses: losses.length,
    profitFactor: lost === 0 ? null : wins.reduce((a, b) => a + b, 0) / lost,
    dayWinPct: days.length ? (days.filter((d) => d === "win").length / days.length) * 100 : null,
    days: days.length,
    dayBreakevenR: dayThreshold,
    avgWinR: mean(wins),
    avgLossR: mean(losses),
  };
}
