/**
 * Which accounts the pages show (Phase 2C). Stored in a cookie and always re-checked against the
 * user's own accounts, so a forged or stale id selects nothing. Pure, so it is unit-tested.
 */

import type { AccountForm, Currency } from "./model";

export const SELECTION_COOKIE = "chartemis.accounts";
export const MAX_SELECTED = 50;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type SelectionValue = "all" | readonly string[];

/** "all", or the chosen ids. Anything malformed reads as "all". */
export function parseSelection(raw: string | undefined | null): SelectionValue {
  if (!raw || raw === "all") return "all";
  const ids = [...new Set(raw.split(",").map((s) => s.trim().toLowerCase()))].filter((id) => UUID.test(id)).slice(0, MAX_SELECTED);
  return ids.length ? ids : "all";
}

export const serializeSelection = (value: SelectionValue): string => (value === "all" ? "all" : value.join(","));

/** A backtest account type: the one test used everywhere (0017 keeps `is_backtest` and the category in step). */
export const isBacktestType = (t: { readonly isBacktest: boolean; readonly category?: string | null }): boolean => t.isBacktest || t.category === "backtest";

/** The ids of your backtest account types. */
export const backtestTypeIds = (types: readonly { readonly id: string; readonly isBacktest: boolean; readonly category?: string | null }[]): ReadonlySet<string> =>
  new Set(types.filter(isBacktestType).map((t) => t.id));

/**
 * Your live accounts: every account whose type is known and isn't backtest, archived ones included (the
 * selector's "Show archived"). The header's selection is made from these only (V1.2 P0-1, Ikram 6 Dec
 * 2026), so a page that reads the selection can never hold a backtest trade; backtest data lives under
 * Backtesting. An account whose type can't be found is left out (fails closed).
 */
export function liveAccountsOf<A extends { readonly typeId: string }>(accounts: readonly A[], types: Parameters<typeof backtestTypeIds>[0]): A[] {
  const known = new Set(types.map((t) => t.id));
  const backtest = backtestTypeIds(types);
  return accounts.filter((a) => known.has(a.typeId) && !backtest.has(a.typeId));
}

export interface Selection {
  /** The accounts the page shows. */
  readonly accounts: readonly AccountForm[];
  /** True when the page shows all active accounts. */
  readonly all: boolean;
  /** One currency, "mixed" when they differ (Q13, Q93), or null with no account at all. */
  readonly currency: Currency | "mixed" | null;
}

/**
 * The selection the page shows. Only the user's own ids count. An archived account counts only
 * when it was chosen by id. If nothing chosen still exists, all active accounts are shown.
 */
export function resolveSelection(accounts: readonly AccountForm[], value: SelectionValue): Selection {
  const active = accounts.filter((a) => a.status === "active");
  const chosen = value === "all" ? [] : accounts.filter((a) => value.includes(a.id));
  const all = chosen.length === 0;
  const shown = all ? active : chosen;
  const currencies = [...new Set(shown.map((a) => a.currency))];
  return { accounts: shown, all, currency: currencies.length === 0 ? null : currencies.length === 1 ? currencies[0]! : "mixed" };
}

/** The selector's button text. */
export function selectionLabel(selection: Selection): string {
  if (selection.all) return "All accounts";
  if (selection.accounts.length === 1) return selection.accounts[0]!.name;
  return `${selection.accounts.length} accounts`;
}

/** "these accounts use USD and GBP". */
export const mixedReason = (currencies: readonly Currency[]) =>
  currencies.length > 1 ? `these accounts use ${currencies.slice(0, -1).join(", ")} and ${currencies.at(-1)}` : "these accounts use different currencies";
