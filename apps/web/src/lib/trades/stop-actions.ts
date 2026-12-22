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

/** `confirm_trade_stops` takes at most this many at once (0037). */
const CONFIRM_CHUNK = 500;
/** The Trades table reads at most this many trades. */
const CONFIRM_MAX = 20_000;

export type ConfirmStopsResult =
  | { readonly ok: true; readonly confirmed: number }
  | { readonly ok: false; readonly message: string; /** Saved before the failure. */ readonly confirmed: number };

/**
 * Confirm the stops listed in the preview (Confirm all shown), each on the revision it was shown at: one
 * changed since is left unconfirmed, so the count can be lower than the list. Changes no figure.
 */
export async function confirmStops(list: unknown): Promise<ConfirmStopsResult> {
  await requireUser("/trades");
  const bad = { ok: false, message: UNREADABLE, confirmed: 0 } as const;
  if (!Array.isArray(list) || !list.length || list.length > CONFIRM_MAX) return bad;
  const stops: { id: string; rev: number }[] = [];
  const seen = new Set<string>();
  for (const x of list as { id?: unknown; rev?: unknown }[]) {
    if (!x || !isUuid(x.id) || seen.has(x.id) || typeof x.rev !== "number" || !Number.isSafeInteger(x.rev) || x.rev < 1) return bad;
    seen.add(x.id);
    stops.push({ id: x.id, rev: x.rev });
  }
  const supabase = await createClient();
  let confirmed = 0;
  let failure: string | null = null;
  for (let i = 0; i < stops.length && failure === null; i += CONFIRM_CHUNK) {
    const { data, error } = await supabase.rpc("confirm_trade_stops", { p_stops: stops.slice(i, i + CONFIRM_CHUNK) });
    if (error || typeof data !== "number") failure = refused(error ?? {}).message;
    else confirmed += data;
  }
  if (confirmed) {
    revalidatePath("/trades");
    revalidatePath("/trades/[id]", "page");
    revalidatePath("/");
  }
  return failure === null ? { ok: true, confirmed } : { ok: false, message: failure, confirmed };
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
