/**
 * Where a trade page's Older / Newer (and J/K) may step (V1.2 P0-1, Ikram 6 Dec 2026). Pure, so it is
 * unit-tested.
 * - A backtest session's trade stays within its session, in that session's trades only.
 * - Any other trade walks the header's selection (live accounts only) when it holds the trade's
 *   account, else the trade's own account; it never steps onto a session's trade.
 */
export interface NeighbourScope {
  readonly accountIds: readonly string[];
  /** The session to stay in; null = trades in no session only. */
  readonly sessionId: string | null;
}

export function neighbourScope(row: { readonly account_id: string; readonly backtest_session_id: string | null }, selectedAccountIds: readonly string[]): NeighbourScope {
  if (row.backtest_session_id) return { accountIds: [row.account_id], sessionId: row.backtest_session_id };
  return { accountIds: selectedAccountIds.includes(row.account_id) ? [...selectedAccountIds] : [row.account_id], sessionId: null };
}
