import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { RealisedTrade } from "@chartemis/core";
import { createClient } from "@/lib/supabase/server";
import { loadFillHistory, tradesUnchanged } from "@/lib/trades/history-read";
import { byTradeIds, type LiveTrade } from "./dataset";
import { realisedTradeOf, type LegRow } from "./fills";

/** Up to this many trades fit in one request by id. */
const FEW = 100;

async function fillsOf(ids: readonly string[]): Promise<ReadonlyMap<string, readonly LegRow[]>> {
  const supabase = await createClient();
  const rows = await byTradeIds(ids, (chunk) => (f, t) => supabase.from("trade_legs").select("id, trade_id, side, at, price, lots, sort").in("trade_id", chunk).order("trade_id").order("id").range(f, t));
  const out = new Map<string, LegRow[]>();
  for (const l of rows) out.set(l.trade_id, [...(out.get(l.trade_id) ?? []), l]);
  return out;
}

/**
 * The selected trades' fills for the realised drawdown (5B-ii), read only where the Dashboard needs
 * them and only for its trades (server-code-reviewer, 29 Nov): not part of the shared dataset, so a
 * failed read here never takes the other figures down. Null on a failed read, or when a trade changed
 * since the dataset was read: the caller then counts every trade whole at its close and says so. The caller has checked the user (the dataset read).
 */
export async function loadFills(trades: readonly LiveTrade[]): Promise<ReadonlyMap<string, RealisedTrade> | null> {
  try {
    // A few trades' fills by id; a longer list with the whole history's, in one read however long it is.
    const whole = trades.length > FEW ? await loadFillHistory(trades.map((t) => t.accountId)) : null;
    // The history names every trade, so one it lacks was saved between the two reads: unread, never "no fills".
    if (whole && trades.some((t) => !whole.has(t.id))) return null;
    const legsOf = whole ?? (await fillsOf(trades.map((t) => t.id)));
    // A trade edited since the figures were read would have its new fills split its old result.
    if (trades.length && !(await tradesUnchanged())) return null;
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
