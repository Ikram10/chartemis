import { dashboardFigures, type DashboardFigures, type DisciplineItem } from "./figures";
import type { Dataset, LiveTrade } from "@/lib/analytics/dataset";

/** What the live figures need of the ledgers: each account's balance just before an instant. */
export type BalanceBefore = ReadonlyMap<string, { readonly balanceBefore: (at: Date) => number }>;

/**
 * The live Dashboard's figures (5B-ii) from the analytics dataset (live, closed trades on the
 * selected accounts less backtest ones; missed and sample trades never reach it) and the ledgers.
 *
 * - `startBalance` (the base for %, Q30) is the accounts' base balances added together, null when
 *   their currencies differ (Q93).
 * - The opening balance is each account's ledger balance just before the set's first close, so a
 *   period that starts later starts from the real balance, payouts and resets before it counted.
 */
export function liveDashboardFigures(dataset: Dataset, trades: readonly LiveTrade[], ledgers: BalanceBefore): DashboardFigures {
  const currencies = new Set(dataset.accounts.map((a) => a.currency));
  const single = currencies.size === 1;
  const startBalance = single ? dataset.accounts.reduce((s, a) => s + a.baseBalance, 0) : null;
  const first = trades[0];
  const openingBalance =
    single && first ? dataset.accounts.reduce((s, a) => s + (ledgers.get(a.id)?.balanceBefore(first.closedAt) ?? a.baseBalance), 0) : startBalance;
  const bands = new Set(dataset.accounts.map((a) => a.breakevenR));
  const graded = trades.flatMap((t): DisciplineItem[] => {
    const g = dataset.grades.get(t.id);
    return g ? [g] : [];
  });
  return dashboardFigures({
    trades,
    graded,
    startBalance,
    openingBalance,
    fills: dataset.fills,
    breakevenR: bands.size === 1 ? [...bands][0]! : 0.1,
    timeZone: dataset.timeZone,
  });
}

