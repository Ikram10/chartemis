import "server-only";
/**
 * The live "Check stops" list (premium plan D4): your newest trades in the live selection, as
 * grading reads them (loadGradingData: live accounts only, never a backtest one), plus each trade's
 * import source, stop provenance and the cap its saved grade recorded.
 */
import { requireUser } from "@/lib/auth/user";
import { loadSelection } from "@/lib/accounts/data";
import { loadGradingData } from "@/lib/grading/data";
import { createClient } from "@/lib/supabase/server";
import { missingStopRows, movedStopRows, type MissingStopRow, type MovedStopRow, type StopProvenance } from "./moved-stop-rows";

export interface MovedStops {
  readonly rows: readonly MovedStopRow[];
  /** How many trades were checked (grading's window: your newest 500 in the selection). */
  readonly checked: number;
  /** Every unconfirmed imported stop in the selected accounts, moved-looking or not. */
  readonly unconfirmed: number;
  /** Of those, how many were in the checked window (the rest are older and were not checked). */
  readonly unconfirmedChecked: number;
  /** Trades with no usable stop (so no R), among those checked; winners first. */
  readonly missing: readonly MissingStopRow[];
  /** Every trade checked, for Confirm all shown: one not here was never judged. */
  readonly checkedIds: readonly string[];
}

const capOf = (snapshot: unknown): number | null => {
  const v = snapshot && typeof snapshot === "object" ? (snapshot as { riskCapPct?: unknown }).riskCapPct : null;
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
};

export async function loadMovedStops(pathname = "/trades/stops"): Promise<MovedStops> {
  await requireUser(pathname);
  const [data, { selection }] = await Promise.all([loadGradingData(), loadSelection()]);
  const unconfirmed = await countUnconfirmedStops(selection.accounts.map((a) => a.id));
  const trades = Object.values(data.trades);
  const ids = trades.map((t) => t.slug);
  if (!ids.length) return { rows: [], checked: 0, unconfirmed, unconfirmedChecked: 0, missing: [], checkedIds: [] };
  const supabase = await createClient();
  const [rows, reviews] = await Promise.all([
    supabase.from("trades").select("id, source, stop_source").in("id", ids),
    supabase.from("trade_reviews").select("trade_id, snapshot").in("trade_id", ids),
  ]);
  if (rows.error || reviews.error) throw new Error("Could not read your stops");
  const capOfTrade = new Map((reviews.data ?? []).map((r) => [r.trade_id, capOf(r.snapshot)]));
  const provenance = new Map<string, StopProvenance>(
    (rows.data ?? []).map((r) => [r.id, { source: r.source, stopSource: r.stop_source, gradedCapPct: capOfTrade.get(r.id) ?? null }]),
  );
  const inWindow = trades.filter((t) => {
    const p = provenance.get(t.slug);
    return p && p.source !== "manual" && p.stopSource === "inferred" && t.stopField !== null;
  }).length;
  return {
    rows: movedStopRows(trades, provenance, data.risk),
    checked: ids.length,
    unconfirmed,
    unconfirmedChecked: inWindow,
    missing: missingStopRows(trades, provenance),
    checkedIds: ids,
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
