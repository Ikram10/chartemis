import "server-only";
import { cache } from "react";
import { loadAccounts, loadAccountTypes } from "@/lib/accounts/data";
import { tryLoadReviews } from "@/lib/grading/reviews";
import { createClient } from "@/lib/supabase/server";
import { byReplay, type BacktestTrade } from "./figures";
import { liveAccountsOf, serializeSelection, type SelectionValue } from "@/lib/accounts/selection";
import type { AccountForm } from "@/lib/accounts/model";
import { collapseCopies, liveScope, type CopiesMode } from "./live-scope";

/**
 * Compare's live side (6C-ii-b): your closed live trades on the models you backtest, with their full
 * stored grades (`rule_hash` needs the snapshot's pass mark and applies-to, which the dataset's grades
 * leave out). Whatever the header selects: every active live account by default (Q196), or the account
 * or group picked on Compare (`?accounts=`, archived ones allowed; Codex review W4, 12 Dec 2026); never
 * a backtest account (Q125). Copies across accounts count once with `?copies=once`. Missed and sample
 * trades left out. Discretionary trades are left out entirely (Q197); ungraded ones can't be compared.
 * Newest first, at most LIVE_COMPARE_CAP; past it the oldest are left out and the page says so.
 */

export const LIVE_COMPARE_CAP = 5000;
const PAGE = 1000;

export interface LiveCompareSide {
  readonly trades: readonly BacktestTrade[];
  readonly capped: boolean;
  /** False when the grades couldn't be read: the page says the live side couldn't be read. */
  readonly read: boolean;
  /** How many live accounts were read, for the page's subtitle. */
  readonly accounts: number;
  /** Every live account you have (active and archived), for the picker. */
  readonly choices: readonly Pick<AccountForm, "id" | "name" | "currency" | "status">[];
  /** The accounts as applied: "all" = every active live account. */
  readonly value: SelectionValue;
  /** Trades that look copied from another account's trade (found whatever `copies` says). */
  readonly copiesFound: number;
  readonly copies: CopiesMode;
  /** The link named accounts, none of them your live accounts: every active one is shown instead. */
  readonly staleLink: boolean;
}

/** Called with your backtested model ids (any order): keyed on one string, so a second caller shares the read. */
export const loadLiveCompare = (modelIds: readonly string[], value: SelectionValue = "all", copies: CopiesMode = "each") =>
  readLive([...modelIds].sort().join(","), serializeSelection(value === "all" ? "all" : [...value].sort()), copies);

const readLive = cache(async (key: string, valueKey: string, copies: CopiesMode): Promise<LiveCompareSide> => {
  const modelIds = key ? key.split(",") : [];
  const asked: SelectionValue = valueKey === "all" ? "all" : valueKey.split(",");
  const [types, accounts] = await Promise.all([loadAccountTypes(), loadAccounts()]);
  // Fails closed on an unknown account type, as the header's selector (V1.2 P0-1).
  const liveAll = liveAccountsOf(accounts, types);
  const choices = liveAll.map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  const scope = liveScope(liveAll, asked);
  const live = scope.accounts;
  const empty = { trades: [], capped: false, read: true, accounts: live.length, choices, value: scope.value, copiesFound: 0, copies, staleLink: asked !== "all" && scope.all } as const;
  if (!modelIds.length || !live.length) return empty;
  const supabase = await createClient();
  const breakevenOf = new Map(live.map((a) => [a.id, a.breakevenR]));

  const rows: { id: string; account_id: string; model_id: string | null; symbol: string; direction: string; opened_at: string; closed_at: string | null; r: number | null }[] = [];
  for (let from = 0; from <= LIVE_COMPARE_CAP; from += PAGE) {
    const { data, error } = await supabase
      .from("trades")
      // Graded and rule-following only, so the cap counts trades that can be compared (rules-auditor).
      .select("id, account_id, model_id, symbol, direction, opened_at, closed_at, r, trade_reviews!inner(trade_id)")
      .in("account_id", live.map((a) => a.id))
      .in("model_id", [...modelIds])
      .eq("discretionary", false)
      .eq("trade_type", "live")
      .is("archived_at", null)
      .not("closed_at", "is", null)
      .order("opened_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, Math.min(from + PAGE - 1, LIVE_COMPARE_CAP));
    if (error || !data) return { ...empty, read: false };
    rows.push(...data.map(({ trade_reviews: _r, ...t }) => (void _r, t)));
    if (data.length < PAGE) break;
  }
  const capped = rows.length > LIVE_COMPARE_CAP;
  if (capped) rows.length = LIVE_COMPARE_CAP;
  const found = collapseCopies(rows.map((t) => ({ ...t, accountId: t.account_id, modelId: t.model_id, openedAt: t.opened_at })));
  const counted = copies === "once" ? found.kept : rows;
  const reviews = await tryLoadReviews(counted.map((t) => t.id));
  if (!reviews) return { ...empty, capped, read: false, copiesFound: found.copies };
  const trades = counted
    .flatMap((t): BacktestTrade[] => {
      const snapshot = reviews.get(t.id)?.snapshot ?? null;
      // Ungraded trades have no rule set: they can't be on either side.
      return snapshot
        ? [{ id: t.id, side: "live", session: null, n: 0, symbol: t.symbol, direction: t.direction === "short" ? "short" : "long", openedAt: t.opened_at, closedAt: t.closed_at!, r: t.r, breakevenR: breakevenOf.get(t.account_id), snapshot }]
        : [];
    })
    .sort(byReplay);
  return { ...empty, trades, capped, copiesFound: found.copies };
});
