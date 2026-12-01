import "server-only";
import { excursionInR } from "@chartemis/core";
import { unstable_rethrow } from "next/navigation";
import { byTradeIds, type LiveTrade } from "@/lib/analytics/dataset";
import { createClient } from "@/lib/supabase/server";

/** At most this many trades are read for What-If's price evidence; past it, gross R stands in (the page says so). */
export const MAX_PRICE_TRADES = 5000;

export interface ToolPrices {
  /** Each trade's best exit in stop distances from entry, from its stored legs' prices. */
  readonly exitR: ReadonlyMap<string, number>;
  /** Each trade's typed MFE in stop distances (null MAE/MFE trades are absent). */
  readonly mfeR: ReadonlyMap<string, number>;
}

/**
 * What-If's price evidence (Phase 5F-ii): the trades' entry, stop, typed MAE/MFE and exit legs, read
 * after the dataset's sign-in check, scoped by RLS. A trade with no usable stop has no R and is left
 * as it was by What-If anyway. Null on a failed read, or past `MAX_PRICE_TRADES`.
 */
export async function loadToolPrices(trades: readonly LiveTrade[]): Promise<ToolPrices | null> {
  if (trades.length > MAX_PRICE_TRADES) return null;
  const ids = trades.filter((t) => t.r !== null).map((t) => t.id);
  if (!ids.length) return { exitR: new Map(), mfeR: new Map() };
  try {
    const supabase = await createClient();
    const [rows, legs] = await Promise.all([
      byTradeIds(ids, (chunk) => (f, t) => supabase.from("trades").select("id, direction, entry, stop, mae, mfe").in("id", chunk).order("id").range(f, t)),
      byTradeIds(ids, (chunk) => (f, t) => supabase.from("trade_legs").select("id, trade_id, side, price").in("trade_id", chunk).order("trade_id").order("id").range(f, t)),
    ]);
    const exitR = new Map<string, number>();
    const mfeR = new Map<string, number>();
    const byTrade = new Map(rows.map((r) => [r.id, r]));
    for (const l of legs) {
      const r = byTrade.get(l.trade_id);
      if (!r || r.stop === null) continue;
      const opening = r.direction === "short" ? "sell" : "buy";
      if (l.side === opening) continue;
      const distance = Math.abs(r.entry - r.stop);
      if (!(distance > 0)) continue;
      const sign = r.direction === "short" ? -1 : 1;
      const x = (sign * (l.price - r.entry)) / distance;
      if (!Number.isFinite(x)) continue;
      exitR.set(l.trade_id, Math.max(exitR.get(l.trade_id) ?? -Infinity, x));
    }
    for (const r of rows) {
      if (r.stop === null || r.mae === null || r.mfe === null) continue;
      const ex = excursionInR({ direction: r.direction === "short" ? "short" : "long", entry: r.entry, stop: r.stop, mae: r.mae, mfe: r.mfe });
      if (ex) mfeR.set(r.id, ex.mfe);
    }
    return { exitR, mfeR };
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}
