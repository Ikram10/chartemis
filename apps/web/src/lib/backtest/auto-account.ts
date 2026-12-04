/**
 * The backtest account New session makes when you have none (Q195, Ikram, 3 Dec 2026): "Backtest",
 * 100,000 in your usual currency, editable later in Settings → Accounts. The account keeps backtest
 * trades out of your live figures and gives sizing a balance, currency and breakeven band. Pure.
 */

export const AUTO_ACCOUNT_NAME = "Backtest";
export const AUTO_ACCOUNT_BALANCE = 100_000;

export type AccountCurrency = "USD" | "GBP" | "EUR";
const CURRENCIES: readonly AccountCurrency[] = ["USD", "GBP", "EUR"];

/**
 * Your usual currency: the most common among your active live (non-backtest) accounts; on a tie, the
 * newest account's; with none, USD.
 */
export function usualCurrency(accounts: readonly { readonly currency: string; readonly createdAt?: string | null }[]): AccountCurrency {
  const known = accounts.filter((a): a is { currency: AccountCurrency; createdAt?: string | null } => CURRENCIES.includes(a.currency as AccountCurrency));
  if (!known.length) return "USD";
  const counts = new Map<AccountCurrency, number>();
  for (const a of known) counts.set(a.currency, (counts.get(a.currency) ?? 0) + 1);
  const top = Math.max(...counts.values());
  const tied = new Set([...counts].filter(([, n]) => n === top).map(([c]) => c));
  if (tied.size === 1) return [...tied][0]!;
  const newest = [...known].filter((a) => tied.has(a.currency)).sort((a, b) => Date.parse(b.createdAt ?? "") - Date.parse(a.createdAt ?? "") || 0)[0];
  return newest?.currency ?? "USD";
}

/** "Backtest", or "Backtest 2", "Backtest 3" … when an active account already has the name (Q84: names are unique among active accounts, case ignored). */
export function autoAccountName(activeNames: readonly string[]): string {
  const taken = new Set(activeNames.map((n) => n.trim().toLowerCase()));
  if (!taken.has(AUTO_ACCOUNT_NAME.toLowerCase())) return AUTO_ACCOUNT_NAME;
  for (let i = 2; ; i++) if (!taken.has(`${AUTO_ACCOUNT_NAME} ${i}`.toLowerCase())) return `${AUTO_ACCOUNT_NAME} ${i}`;
}

/** What New session shows in place of the account picker: "Backtest · 100,000 USD". */
export interface AutoAccount {
  readonly name: string;
  readonly currency: AccountCurrency;
  readonly label: string;
}

export function autoAccount(activeNames: readonly string[], currency: AccountCurrency): AutoAccount {
  const name = autoAccountName(activeNames);
  return { name, currency, label: `${name} · ${AUTO_ACCOUNT_BALANCE.toLocaleString("en-GB")} ${currency}` };
}

/**
 * The account New session shows and `saveSession` makes, from all your accounts and types: a name free
 * among your active accounts, in the usual currency of your active live ones. One helper, so the form
 * and the save never disagree.
 */
export function autoAccountFor(
  accounts: readonly { readonly name: string; readonly status: string; readonly typeId: string; readonly currency: string }[],
  types: readonly { readonly id: string; readonly isBacktest: boolean }[],
): AutoAccount {
  const active = accounts.filter((a) => a.status === "active");
  const live = new Set(types.filter((t) => !t.isBacktest).map((t) => t.id));
  return autoAccount(
    active.map((a) => a.name),
    usualCurrency(active.filter((a) => live.has(a.typeId))),
  );
}
