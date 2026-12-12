"use server";

/**
 * Stop provenance (0037; Codex trader review W1, Ikram 12 Dec 2026). An imported stop read from a
 * closing row is unconfirmed: the trader confirms it as the stop the trade opened with, or corrects
 * it. A correction's risk and R come from core (`computeR`, net of every cost), as a stop typed in
 * the grading panel does; 0037 checks R = net ÷ risk again. A graded trade keeps its grade and its
 * snapshot (non-negotiable 3): the trade page then says it changed since it was graded (Q134).
 */
import { computeR, validateStop } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/user";
import { loadGradingData } from "@/lib/grading/data";
import { parsePrice } from "@/lib/grading/engine";
import { refused, UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "./input";

export type StopResult = { readonly ok: true; readonly rev?: number } | { readonly ok: false; readonly message: string; readonly conflict?: boolean };

const revalidate = (id: string) => {
  revalidatePath(`/trades/${id}`);
  revalidatePath("/trades");
  revalidatePath("/");
  revalidatePath("/backtest", "layout");
};

/** Confirm the stop on the trade is the one it opened with. Changes no figure, so no rev. */
export async function confirmStop(id: unknown, rev: unknown): Promise<StopResult> {
  await requireUser("/trades");
  if (!isUuid(id) || typeof rev !== "number" || !Number.isSafeInteger(rev) || rev < 1) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("confirm_trade_stops", { p_stops: [{ id, rev }] });
  if (error || typeof data !== "number") return { ok: false, message: refused(error ?? {}).message };
  if (data !== 1) return { ok: false, conflict: true, message: "This stop could not be confirmed. Reload to see the latest trade." };
  revalidate(id);
  return { ok: true };
}

/** Correct an imported trade's stop to the one it opened with. */
export async function correctStop(id: unknown, rev: unknown, stopText: unknown): Promise<StopResult> {
  await requireUser("/trades");
  if (!isUuid(id) || typeof rev !== "number" || !Number.isInteger(rev) || rev < 1 || typeof stopText !== "string" || stopText.length > 30) {
    return { ok: false, message: UNREADABLE };
  }
  const stop = parsePrice(stopText);
  if (stop === null) return { ok: false, message: "Type the stop as a price." };
  // The trade as grading reads it: fills, costs and the pip value at entry, on any of your accounts.
  const data = await loadGradingData(id);
  const t = data.trades[id];
  if (!t) return { ok: false, message: "This trade's stop can't be changed here: it may be archived, missed, or waiting for a pip value. Reload the page.", conflict: true };
  if (t.rev !== rev) return { ok: false, message: "This trade was changed in another tab or window. Reload to see the latest.", conflict: true };
  const direction = t.direction === "Long" ? "long" : "short";
  if (!validateStop(direction, t.entry, stop).ok) return { ok: false, message: "The stop must be on the loss side of the entry." };
  if (t.pipValuePerLot === null) return { ok: false, message: "This instrument has no pip value in your account's currency yet, so its R can't be worked out." };
  const r = computeR({ direction, entry: t.entry, stop, lots: t.lots, pipSize: t.pipSize, pipValuePerLot: t.pipValuePerLot, grossPnl: t.gross, commission: t.commission, swap: t.swap });
  if (r.kind !== "ok") return { ok: false, message: "The stop must be on the loss side of the entry." };
  const target = t.targetField;
  const plannedR = target !== null && (direction === "long" ? target > t.entry : target < t.entry) ? Math.abs(target - t.entry) / Math.abs(t.entry - stop) : null;
  const supabase = await createClient();
  const { data: saved, error } = await supabase.rpc("set_trade_stop", { p: { tradeId: id, stop, risk: r.risk, r: r.r, plannedR }, p_rev: rev });
  if (error || typeof saved !== "number") return { ok: false, message: refused(error ?? {}).message, conflict: error?.code === "40001" || error?.code === "P0002" };
  revalidate(id);
  return { ok: true, rev: saved };
}
