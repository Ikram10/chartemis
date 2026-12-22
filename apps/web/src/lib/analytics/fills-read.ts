import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { RealisedTrade } from "@chartemis/core";
import { createClient } from "@/lib/supabase/server";
import { loadFillHistory, readTradesNow } from "@/lib/trades/history-read";
import type { BalanceTrade } from "@/lib/trades/history";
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

type TradeNow = Pick<BalanceTrade, "id" | "direction" | "lots" | "gross" | "commission" | "net" | "opened_at" | "closed_at">;

/**
 * Whether the trades still stand as the figures read them. Asked after the fills, on every value the fills
 * are measured against: a save writes a trade and its fills together, so fills read between two equal
 * readings of a trade are that trade's own. No clock or save time is trusted (Codex, #267).
 */
async function unchanged(trades: readonly LiveTrade[], whole: boolean): Promise<boolean> {
  let rows: readonly TradeNow[];
  if (whole) rows = await readTradesNow(trades.map((t) => t.accountId));
  else {
    const supabase = await createClient();
    const read = await byTradeIds(trades.map((t) => t.id), (chunk) => (f, t) => supabase.from("trades").select("id, direction, lots, gross, commission, net, opened_at, closed_at").in("id", chunk).order("id").range(f, t));
    rows = read.flatMap((t) => (t.closed_at !== null && t.net !== null ? [{ ...t, closed_at: t.closed_at, net: t.net }] : []));
  }
  const now = new Map(rows.map((r) => [r.id, r]));
  return trades.every((t) => {
    const n = now.get(t.id);
    return n !== undefined && (n.direction === "short" ? "short" : "long") === t.direction && (n.lots ?? 0) === t.lots && (n.gross ?? 0) === t.gross && n.commission === t.commission && n.net === t.net
      && Date.parse(n.opened_at) === t.openedAt.getTime() && Date.parse(n.closed_at) === t.closedAt.getTime();
  });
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
    if (!(await unchanged(trades, whole !== null))) return null;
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
