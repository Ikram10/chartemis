import "server-only";
import { checkExcursionFills } from "@chartemis/core";
import { createClient } from "@/lib/supabase/server";
import { readAll } from "@/lib/trades/ledger";

const CHUNK = 100;

/**
 * Q80 for lists (4C-ii): the trades whose stored MAE / MFE breaks Q6 on their fills (design-direction
 * §3, Q129), so the table, the cards and Models withhold the A+ laurel exactly as the trade page
 * does. Only trades with both values typed are read (few), and only their fills' side and price.
 * A failed read throws; callers that show grades already catch it.
 */
export async function excursionBreaks(trades: readonly { id: string; direction: string; mae: number | null; mfe: number | null }[]): Promise<ReadonlySet<string>> {
  const typed = trades.filter((t) => t.mae !== null && t.mfe !== null);
  const out = new Set<string>();
  if (!typed.length) return out;
  const supabase = await createClient();
  const ids = typed.map((t) => t.id);
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));
  const legs = (
    await Promise.all(
      chunks.map(async (c) => {
        const rows = await readAll((f, to) => supabase.from("trade_legs").select("id, trade_id, side, price").in("trade_id", c).order("trade_id").order("id").range(f, to));
        if (!rows) throw new Error("Could not read your trades' fills");
        return rows;
      }),
    )
  ).flat();
  for (const t of typed) {
    const opening = t.direction === "short" ? "sell" : "buy";
    const own = legs.filter((l) => l.trade_id === t.id);
    const entries = own.filter((l) => l.side === opening).map((l) => l.price);
    const exits = own.filter((l) => l.side !== opening).map((l) => l.price);
    if (!entries.length || !exits.length) continue;
    if (!checkExcursionFills({ direction: t.direction === "short" ? "short" : "long", entries, exits, mae: t.mae!, mfe: t.mfe! }).ok) out.add(t.id);
  }
  return out;
}
