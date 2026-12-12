import type { SelectionValue } from "@/lib/accounts/selection";

/**
 * Compare's live side by account (Codex review W4, Q196 reopened, Ikram 12 Dec 2026): every active live
 * account (the default, kept), one account, or a group you pick, archived ones included (a passed
 * challenge is still evidence). Never a backtest account: the caller passes live accounts only.
 *
 * A trade copied to several accounts is one decision executed several times. `collapseCopies` finds
 * them (same model, pair and side on different accounts, opened within COPY_WINDOW_MS of the first),
 * so Compare can count each decision once; by default every execution counts, as before.
 */

export const COPY_WINDOW_MS = 60_000;

export type CopiesMode = "each" | "once";

export const parseCopies = (raw: string | undefined | null): CopiesMode => (raw === "once" ? "once" : "each");

export interface ScopeAccount {
  readonly id: string;
  readonly status: string;
}

export interface LiveScope<A extends ScopeAccount> {
  /** The accounts the live side reads. */
  readonly accounts: readonly A[];
  /** True when it is every active live account (the default, or a link that named none of yours). */
  readonly all: boolean;
  /** The value as applied: "all" when nothing chosen is one of your live accounts. */
  readonly value: SelectionValue;
}

/** The accounts for `value` among your live accounts; an id that isn't one of them is dropped. */
export function liveScope<A extends ScopeAccount>(live: readonly A[], value: SelectionValue): LiveScope<A> {
  const chosen = value === "all" ? [] : live.filter((a) => value.includes(a.id));
  if (!chosen.length) return { accounts: live.filter((a) => a.status === "active"), all: true, value: "all" };
  return { accounts: chosen, all: false, value: chosen.map((a) => a.id) };
}

export interface CopyRow {
  readonly id: string;
  readonly accountId: string;
  readonly modelId: string | null;
  readonly symbol: string;
  readonly direction: string;
  readonly openedAt: string;
}

/**
 * Splits rows into the first execution of each decision and its copies. A row is a copy when an earlier
 * kept row (by open time, then id) has the same model, symbol and side, is on another account, opened at
 * most COPY_WINDOW_MS before it, and has no copy on this row's account yet (two trades on one account are
 * two decisions). The kept row stands for the decision: its R, its grade and its account's breakeven
 * band, so copies sized differently or on accounts with other bands can read another result. The
 * caller caps by execution before collapsing, so a capped read finds fewer decisions and copies.
 */
export function collapseCopies<T extends CopyRow>(rows: readonly T[]): { readonly kept: T[]; readonly copies: number } {
  const at = (r: CopyRow) => Date.parse(r.openedAt);
  const sorted = [...rows].sort((a, b) => at(a) - at(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const kept: T[] = [];
  const groups: { lead: T; time: number; accounts: Set<string> }[] = [];
  let copies = 0;
  for (const row of sorted) {
    const time = at(row);
    const key = (r: CopyRow) => `${r.modelId ?? ""}|${r.symbol.toUpperCase()}|${r.direction}`;
    const group = Number.isFinite(time)
      ? groups.find((g) => key(g.lead) === key(row) && time - g.time <= COPY_WINDOW_MS && !g.accounts.has(row.accountId))
      : undefined;
    if (group) {
      group.accounts.add(row.accountId);
      copies += 1;
      continue;
    }
    kept.push(row);
    if (Number.isFinite(time)) groups.push({ lead: row, time, accounts: new Set([row.accountId]) });
    // Groups older than the window can't take another copy.
    while (groups.length && time - groups[0]!.time > COPY_WINDOW_MS) groups.shift();
  }
  return { kept, copies };
}
