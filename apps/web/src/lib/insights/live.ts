import "server-only";
import { excursionInR, type Insight } from "@chartemis/core";
import { unstable_rethrow } from "next/navigation";
import { byTradeIds, type Dataset, type LiveTrade } from "@/lib/analytics/dataset";
import type { LegRow } from "@/lib/analytics/fills";
import { liveBalances } from "@/lib/dashboard/live-figures";
import { accountTradesFor } from "@/lib/dashboard/views";
import { loadJournal } from "@/lib/journal/data";
import { loadTradingSettings } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { buildInsights } from "./build";

/** A read whose failure leaves its part out, never the page down. */
async function optional<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}

/**
 * The insights of `trades` (Phase 5E-ii), computed on read. The caller has checked the user (the
 * dataset read). Reads only what they need: the legs and typed MAE/MFE of the trades on the wanted
 * close days, your settings (daily stop), the ledgers (each day's starting balance) and Progress
 * (perfect days). A failed read leaves out only the insights that need it; null when the legs read
 * itself fails, so the page can say insights couldn't be read.
 */
export async function loadInsights(pathname: string, dataset: Dataset, trades: readonly LiveTrade[]): Promise<Insight[] | null> {
  if (!trades.length) return [];
  const days = new Set(trades.map((t) => t.day));
  const onDays = dataset.trades.filter((t) => days.has(t.day));
  const ids = onDays.map((t) => t.id);
  const read = async () => {
    const supabase = await createClient();
    const [legRows, rows] = await Promise.all([
      byTradeIds(ids, (chunk) => (f, t) => supabase.from("trade_legs").select("id, trade_id, side, at, price, lots, sort").in("trade_id", chunk).order("trade_id").order("id").range(f, t)),
      byTradeIds(ids, (chunk) => (f, t) => supabase.from("trades").select("id, direction, entry, stop, mae, mfe").in("id", chunk).not("mae", "is", null).order("id").range(f, t)),
    ]);
    return { legRows, rows };
  };
  const [got, saved, ledgers, journal] = await Promise.all([optional(read()), optional(loadTradingSettings(pathname)), optional(accountTradesFor(pathname)), optional(loadJournal(pathname))]);
  if (!got) return null;
  const legs = new Map<string, LegRow[]>();
  for (const l of got.legRows) legs.set(l.trade_id, [...(legs.get(l.trade_id) ?? []), l]);
  const excursions = new Map<string, { mae: number; mfe: number }>();
  for (const r of got.rows) {
    if (r.mae === null || r.mfe === null || r.stop === null) continue;
    const ex = excursionInR({ direction: r.direction === "short" ? "short" : "long", entry: r.entry, stop: r.stop, mae: r.mae, mfe: r.mfe });
    if (ex) excursions.set(r.id, ex);
  }
  const balances = ledgers && !ledgers.failed ? liveBalances(dataset, onDays, ledgers.trades) : null;
  const progress = journal && journal.settings ? journal.progress : null;
  return buildInsights({
    history: dataset.trades,
    trades,
    legs,
    excursions,
    dailyStopPct: saved?.settings?.risk.dailyStopPct ?? null,
    ...(balances?.balanceBefore ? { balanceBefore: balances.balanceBefore } : {}),
    ...(progress ? { perfectDays: new Set(progress.days.filter((d) => d.score.perfect === true).map((d) => d.date)) } : {}),
  });
}
