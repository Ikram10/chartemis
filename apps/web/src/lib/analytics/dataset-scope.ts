/**
 * The analytics dataset's scope (Phase 6C, docs/phases/phase-6.md "The dataset gets a scope"):
 * live trades and backtest trades are never read into one dataset.
 *
 * - **Live** (the default; every Phase 5 screen): the header's selected accounts, less backtest
 *   accounts (Q125).
 * - **Backtest**: every one of your backtest accounts, whatever the header selects (the header's
 *   selector doesn't apply to backtesting), optionally one session.
 *
 * Pure, so both sides of the separation are tested without a database.
 */

export type DatasetScope = { readonly kind: "live" } | { readonly kind: "backtest"; readonly session?: string };

export const LIVE_SCOPE: DatasetScope = { kind: "live" };

/** A stable key for the request cache (React `cache` compares arguments by identity). */
export const scopeKey = (scope: DatasetScope): string => (scope.kind === "live" ? "live" : `backtest:${scope.session ?? ""}`);

export const scopeFromKey = (key: string): DatasetScope => {
  if (!key.startsWith("backtest:")) return LIVE_SCOPE;
  const session = key.slice("backtest:".length);
  return session ? { kind: "backtest", session } : { kind: "backtest" };
};

interface ScopedAccount {
  readonly id: string;
  readonly typeId: string;
}

/**
 * The accounts a scope reads: live = the selection less backtest accounts; backtest = all your
 * backtest accounts (archived ones too: their trades stay in the record).
 */
export function scopeAccounts<A extends ScopedAccount>(selected: readonly A[], all: readonly A[], backtestTypeIds: ReadonlySet<string>, scope: DatasetScope): A[] {
  return scope.kind === "live" ? selected.filter((a) => !backtestTypeIds.has(a.typeId)) : all.filter((a) => backtestTypeIds.has(a.typeId));
}

/**
 * A trade row belongs to the scope: its account is one the scope reads and, for one session, it is in
 * that session. The reader filters every row through this after its query, so a live dataset can never
 * hold a backtest trade, nor a backtest dataset a live one.
 */
export function inScope(row: { readonly account_id: string; readonly backtest_session_id: string | null }, accountIds: ReadonlySet<string>, scope: DatasetScope): boolean {
  if (!accountIds.has(row.account_id)) return false;
  // Live trades never have a session (0027, guardrail 5 and Q188 keep sessions on backtest accounts).
  if (scope.kind === "live") return row.backtest_session_id === null;
  // An empty session means every session, as the query and `scopeKey` read it.
  return !scope.session || row.backtest_session_id === scope.session;
}
