import "server-only";
/**
 * The live "Check stops" list (premium plan D4): your newest trades in the live selection, as
 * grading reads them (loadGradingData: live accounts only, never a backtest one), plus each trade's
 * import source, stop provenance and the cap its saved grade recorded.
 */
import { loadGradingData } from "@/lib/grading/data";
import { createClient } from "@/lib/supabase/server";
import { movedStopRows, type MovedStopRow, type StopProvenance } from "./moved-stop-rows";

export interface MovedStops {
  readonly rows: readonly MovedStopRow[];
  /** How many trades were checked (grading's window: your newest 500 in the selection). */
  readonly checked: number;
  readonly hasRiskRule: boolean;
}

const capOf = (snapshot: unknown): number | null => {
  const v = snapshot && typeof snapshot === "object" ? (snapshot as { riskCapPct?: unknown }).riskCapPct : null;
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
};

export async function loadMovedStops(): Promise<MovedStops> {
  const data = await loadGradingData();
  const trades = Object.values(data.trades);
  const ids = trades.map((t) => t.slug);
  const hasRiskRule = data.risk.maxRiskPct !== null || data.risk.discretionRiskPct !== null || data.risk.drawdown !== null;
  if (!ids.length) return { rows: [], checked: 0, hasRiskRule };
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
  return { rows: movedStopRows(trades, provenance, data.risk), checked: ids.length, hasRiskRule };
}

/**
 * How many live imported trades in the selection still carry an unconfirmed stop (a cheap count for
 * the Trades page's link; the full check runs on Check stops).
 */
export async function countUnconfirmedStops(accountIds: readonly string[]): Promise<number> {
  if (!accountIds.length) return 0;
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
}
