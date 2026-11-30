import type { RealisedTrade } from "@chartemis/core";
import { dashboardFigures, type DashboardFigures, type DisciplineItem } from "./figures";
import type { Dataset, LiveTrade } from "@/lib/analytics/dataset";

/** What the live figures need of the ledgers: each account's balance just before an instant. */
export type BalanceBefore = ReadonlyMap<
  string,
  { readonly balanceBefore: (at: Date) => number; readonly balanceAt?: (at: Date) => number; readonly lastResetBy?: (at: Date) => Date | null }
>;

/**
 * The live Dashboard's figures (5B-ii) from the analytics dataset (live, closed trades on the
 * selected accounts less backtest ones; missed and sample trades never reach it) and the ledgers.
 *
 * - `startBalance` (the base for %, Q30) is the accounts' base balances added together, null when
 *   their currencies differ (Q93).
 * - The opening balance is each account's ledger balance just before the set's first close, so a
 *   period that starts later starts from the real balance, payouts and resets before it counted.
 */
export interface LiveFigures {
  readonly figures: DashboardFigures;
  /** The base for % (Q30); null with mixed currencies (Q93). */
  readonly startBalance: number | null;
  /** Why the balance line isn't drawn, when it isn't. */
  readonly balanceNote: string | null;
  /** Set when a reset inside the period restarts the drawdown. */
  readonly drawdownNote: string | null;
}

/** The money base of a live page's figures, from the ledgers (shared by the Dashboard and Reports). */
export interface LiveBalances {
  /** The selected accounts share one currency (Q93). */
  readonly single: boolean;
  /** The base for % (Q30): the base balances added together; null with mixed currencies. */
  readonly startBalance: number | null;
  /** Each account's ledger balance just before the set's first close, added together; null with mixed currencies or no ledgers. */
  readonly openingBalance: number | null;
  /** The ledgers' balance after an instant (payouts and resets in place, Q81); absent when filtered, mixed or unread. */
  readonly balanceAt?: (at: Date) => number;
  /** The ledgers' balance just before an instant (a day's starting balance); absent when mixed or unread. */
  readonly balanceBefore?: (at: Date) => number;
  /** A reset inside the period: the drawdown restarts there, from the ledger's balance then (Q81). */
  readonly drawdownFrom: { readonly at: Date; readonly opening: number } | null;
  /** The breakeven band the accounts share, else ±0.1R. */
  readonly breakevenR: number;
}

/**
 * The balances behind a live page's figures. `ledgers` null (unread or past their row cap) leaves
 * every balance out, never guessed from the base balance; `filtered` (a filter other than dates)
 * leaves out the balance line, since the set isn't the account's whole history.
 */
export function liveBalances(dataset: Dataset, trades: readonly LiveTrade[], ledgers: BalanceBefore | null, filtered = false): LiveBalances {
  const currencies = new Set(dataset.accounts.map((a) => a.currency));
  const single = currencies.size === 1;
  const startBalance = single ? dataset.accounts.reduce((s, a) => s + a.baseBalance, 0) : null;
  const first = trades[0];
  const balanceBefore = single && ledgers ? (at: Date) => dataset.accounts.reduce((s, a) => s + (ledgers.get(a.id)?.balanceBefore(at) ?? a.baseBalance), 0) : undefined;
  const openingBalance = !balanceBefore ? null : first ? balanceBefore(first.closedAt) : startBalance;
  // The ledger's balance after each close (payouts and resets in place, Q81), summed over the accounts.
  const balanceAt =
    single && ledgers && !filtered
      ? (at: Date) => dataset.accounts.reduce((s, a) => {
          const l = ledgers.get(a.id);
          return s + (l?.balanceAt ? l.balanceAt(at) : a.baseBalance);
        }, 0)
      : undefined;
  // A reset inside the period: the drawdown restarts there, from the ledger's balance then (Q81).
  const last = trades.at(-1);
  let drawdownFrom: { at: Date; opening: number } | null = null;
  if (single && ledgers && balanceBefore && first && last) {
    const resetAt = Math.max(0, ...dataset.accounts.map((a) => ledgers.get(a.id)?.lastResetBy?.(last.closedAt)?.getTime() ?? 0));
    const after = trades.find((t) => t.closedAt.getTime() >= resetAt);
    if (resetAt > first.closedAt.getTime() && after) drawdownFrom = { at: new Date(resetAt), opening: balanceBefore(after.closedAt) };
  }
  const bands = new Set(dataset.accounts.map((a) => a.breakevenR));
  return {
    single,
    startBalance,
    openingBalance,
    ...(balanceAt ? { balanceAt } : {}),
    ...(balanceBefore ? { balanceBefore } : {}),
    drawdownFrom,
    breakevenR: bands.size === 1 ? [...bands][0]! : 0.1,
  };
}

/**
 * `ledgers` is null when the ledgers couldn't be read (or past their row cap): the balance line, the
 * drawdown and Health's money axes are then left out, never drawn from the base balance. With a
 * filter other than dates (`filtered`) the set isn't the account's whole history, so the balance
 * line isn't drawn either; drawdown and Health read "on these trades" from the same opening balance.
 * `fills` null (a failed legs read) counts each trade whole at its close.
 */
export function liveDashboardFigures(
  dataset: Dataset,
  trades: readonly LiveTrade[],
  ledgers: BalanceBefore | null,
  { fills = null, filtered = false }: { fills?: ReadonlyMap<string, RealisedTrade> | null; filtered?: boolean } = {},
): LiveFigures {
  const { single, startBalance, openingBalance, balanceAt, drawdownFrom, breakevenR } = liveBalances(dataset, trades, ledgers, filtered);
  const graded = trades.flatMap((t): DisciplineItem[] => {
    const g = dataset.grades.get(t.id);
    return g ? [g] : [];
  });
  const computed = dashboardFigures({
    trades,
    graded,
    startBalance,
    openingBalance,
    ...(balanceAt ? { balanceAt } : {}),
    drawdownFrom,
    ...(fills ? { fills } : {}),
    breakevenR,
    timeZone: dataset.timeZone,
  });
  const balanceNote = !single
    ? "Your selected accounts use different currencies, so there's no one balance to draw. Pick accounts in one currency."
    : !ledgers
      ? "Your balance couldn't be read just now, so the balance line and drawdown aren't shown. Reload the page to try again."
      : filtered
        ? "The balance line shows with no filters other than dates: filtered trades aren't the account's whole history."
        : null;
  const drawdownNote = drawdownFrom ? `Drawdown counts from the reset on ${drawdownFrom.at.toISOString().slice(0, 10)}.` : null;
  return { figures: filtered && computed.balance ? { ...computed, balance: null } : computed, startBalance, balanceNote, drawdownNote };
}
