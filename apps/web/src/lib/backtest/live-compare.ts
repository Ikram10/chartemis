import "server-only";
import { cache } from "react";
import { loadAccounts, loadAccountTypes } from "@/lib/accounts/data";
import { tryLoadReviews } from "@/lib/grading/reviews";
import { createClient } from "@/lib/supabase/server";
import { byReplay, type BacktestTrade } from "./figures";
import { isBacktestType } from "./input";

/**
 * Compare's live side (6C-ii-b): your closed live trades on the models you backtest, with their full
 * stored grades (`rule_hash` needs the snapshot's pass mark and applies-to, which the dataset's grades
 * leave out). Every active live account, whatever the header selects (Q196: Compare works with a backtest account
 * selected, and across a run of prop accounts), never a backtest or archived one (Q125); missed and sample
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
  /** How many active live accounts were read (Q196), for the page's subtitle. */
  readonly accounts: number;
}

/** Called with your backtested model ids (any order): keyed on one string, so a second caller shares the read. */
export const loadLiveCompare = (modelIds: readonly string[]) => readLive([...modelIds].sort().join(","));

const readLive = cache(async (key: string): Promise<LiveCompareSide> => {
  const modelIds = key ? key.split(",") : [];
  if (!modelIds.length) return { trades: [], capped: false, read: true, accounts: 0 };
  const supabase = await createClient();
  const [types, accounts] = await Promise.all([loadAccountTypes(), loadAccounts()]);
  const backtestTypes = new Set(types.filter(isBacktestType).map((t) => t.id));
  const live = accounts.filter((a) => a.status === "active" && !backtestTypes.has(a.typeId));
  if (!live.length) return { trades: [], capped: false, read: true, accounts: 0 };
  const breakevenOf = new Map(live.map((a) => [a.id, a.breakevenR]));

  const rows: { id: string; account_id: string; symbol: string; direction: string; opened_at: string; closed_at: string | null; r: number | null }[] = [];
  for (let from = 0; from <= LIVE_COMPARE_CAP; from += PAGE) {
    const { data, error } = await supabase
      .from("trades")
      // Graded and rule-following only, so the cap counts trades that can be compared (rules-auditor).
      .select("id, account_id, symbol, direction, opened_at, closed_at, r, trade_reviews!inner(trade_id)")
      .in("account_id", live.map((a) => a.id))
      .in("model_id", [...modelIds])
      .eq("discretionary", false)
      .eq("trade_type", "live")
      .is("archived_at", null)
      .not("closed_at", "is", null)
      .order("opened_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, Math.min(from + PAGE - 1, LIVE_COMPARE_CAP));
    if (error || !data) return { trades: [], capped: false, read: false, accounts: live.length };
    rows.push(...data.map(({ trade_reviews: _r, ...t }) => (void _r, t)));
    if (data.length < PAGE) break;
  }
  const capped = rows.length > LIVE_COMPARE_CAP;
  if (capped) rows.length = LIVE_COMPARE_CAP;
  const reviews = await tryLoadReviews(rows.map((t) => t.id));
  if (!reviews) return { trades: [], capped, read: false, accounts: live.length };
  const trades = rows
    .flatMap((t): BacktestTrade[] => {
      const snapshot = reviews.get(t.id)?.snapshot ?? null;
      // Ungraded trades have no rule set: they can't be on either side.
      return snapshot
        ? [{ id: t.id, side: "live", session: null, n: 0, symbol: t.symbol, direction: t.direction === "short" ? "short" : "long", openedAt: t.opened_at, closedAt: t.closed_at!, r: t.r, breakevenR: breakevenOf.get(t.account_id), snapshot }]
        : [];
    })
    .sort(byReplay);
  return { trades, capped, read: true, accounts: live.length };
});
