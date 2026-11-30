import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { RealisedTrade } from "@chartemis/core";
import { createClient } from "@/lib/supabase/server";
import { byTradeIds, type LiveTrade } from "./dataset";
import { realisedTradeOf, type LegRow } from "./fills";

/**
 * The selected trades' fills for the realised drawdown (5B-ii), read only where the Dashboard needs
 * them and only for its trades (server-code-reviewer, 29 Nov): not part of the shared dataset, so a
 * failed read here never takes the other figures down. Null on a failed read: the caller then counts
 * every trade whole at its close and says so. The caller has checked the user (the dataset read).
 */
export async function loadFills(trades: readonly LiveTrade[]): Promise<ReadonlyMap<string, RealisedTrade> | null> {
  try {
    const supabase = await createClient();
    const rows = await byTradeIds(
      trades.map((t) => t.id),
      (chunk) => (f, t) => supabase.from("trade_legs").select("id, trade_id, side, at, price, lots, sort").in("trade_id", chunk).order("trade_id").order("id").range(f, t),
    );
    const legsOf = new Map<string, LegRow[]>();
    for (const l of rows) legsOf.set(l.trade_id, [...(legsOf.get(l.trade_id) ?? []), l]);
    const out = new Map<string, RealisedTrade>();
    for (const t of trades) {
      const f = realisedTradeOf({ direction: t.direction, lots: t.lots, gross: t.gross, commission: t.commission }, legsOf.get(t.id) ?? []);
      if (f) out.set(t.id, f);
    }
    return out;
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}
