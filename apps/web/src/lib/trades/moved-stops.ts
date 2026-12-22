import "server-only";
/**
 * The live "Check stops" list (premium plan D4): the stops it asks about in the live selection
 * (`loadStopTrades`: live accounts only, never a backtest one), each with its import source, stop
 * provenance and the cap its saved grade recorded.
 */
import { byTradeIds } from "@/lib/analytics/dataset";
import { loadStopTrades } from "@/lib/grading/data";
import { createClient } from "@/lib/supabase/server";
import { missingStopRows, movedStopRows, type MissingStopRow, type MovedStopRow, type StopProvenance } from "./moved-stop-rows";

export interface MovedStops {
  readonly rows: readonly MovedStopRow[];
  /** Every unconfirmed imported stop in the selected accounts, moved-looking or not. */
  readonly unconfirmed: number;
  /** Of those, how many were checked: the newest 500 (the rest are older). */
  readonly unconfirmedChecked: number;
  /** Trades with no usable stop (so no R), among those checked; winners first. */
  /** Older trades with no usable stop, past the newest 500 listed. */
  readonly missingUnread: number;
  readonly missing: readonly MissingStopRow[];
  /** Every trade checked, for Confirm all shown: one not here was never judged. */
  readonly checkedIds: readonly string[];
}

const capOf = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

export async function loadMovedStops(pathname = "/trades/stops"): Promise<MovedStops> {
  const { trades: byId, rows, risk, unconfirmed, unconfirmedRead, missingUnread } = await loadStopTrades(pathname);
  const supabase = await createClient();
  const caps = await byTradeIds(
    rows.map((t) => t.id),
    (chunk) => (f, t) => supabase.from("trade_reviews").select("trade_id, cap:snapshot->riskCapPct").in("trade_id", chunk).order("trade_id").range(f, t),
  );
  const capOfTrade = new Map(caps.map((r) => [r.trade_id, capOf(r.cap)]));
  const provenance = new Map<string, StopProvenance>(rows.map((r) => [r.id, { source: r.source, stopSource: r.stop_source, gradedCapPct: capOfTrade.get(r.id) ?? null }]));
  // Newest first, as read.
  const trades = rows.flatMap((r) => (byId[r.id] ? [byId[r.id]!] : []));
  return {
    rows: movedStopRows(trades, provenance, risk),
    unconfirmed,
    unconfirmedChecked: unconfirmedRead,
    missing: missingStopRows(trades, provenance),
    missingUnread,
    checkedIds: trades.map((t) => t.slug),
  };
}

/**
 * How many live imported trades in the selection still carry an unconfirmed stop (a cheap count for
 * the Trades page's link; the full check runs on Check stops).
 */
export async function countUnconfirmedStops(accountIds: readonly string[]): Promise<number> {
  if (!accountIds.length) return 0;
  try {
    const supabase = await createClient();
    const { count, error } = await supabase
    .from("trades")
    .select("id", { count: "exact", head: true })
    .in("account_id", accountIds)
    .is("archived_at", null)
    .eq("trade_type", "live")
    .neq("source", "manual")
      .eq("stop_source", "inferred");
    return error ? 0 : (count ?? 0);
  } catch {
    // A count is a hint: an unread one never takes a page down.
    return 0;
  }
}
