"use server";

/**
 * Grading drafts on the server (0038; Q137 reopened by the Codex trader review, Ikram 12 Dec 2026).
 * The browser sends the draft and the rev it was based on; a stale rev comes back as a conflict with
 * the server's draft, so the panel can ask which one to keep. A saved grade ends the draft in the
 * database (0038's trigger), on every device.
 */
import { requireUser } from "@/lib/auth/user";
import type { Json } from "@/lib/supabase/database.types";
import { UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/trades/input";
import { parseDraft, type DraftConflict } from "./server-drafts";

export type DraftSyncResult =
  | { readonly ok: true; readonly rev: number }
  | { readonly ok: false; readonly conflict: DraftConflict }
  /** `retry`: a passing failure (the server or the network), worth sending again shortly. */
  | { readonly ok: false; readonly message: string; readonly retry?: boolean };

const AGAIN = "Your draft couldn't be kept on the server just now.";

/** Under 0038's 64 KB, with room for jsonb's own spacing. */
const MAX_BYTES = 40_000;

/** Saves the draft of one of your trades on rev `rev` (0 = new). */
export async function saveGradingDraft(tradeId: unknown, rev: unknown, input: unknown): Promise<DraftSyncResult> {
  await requireUser("/grade");
  const draft = parseDraft(input);
  if (!isUuid(tradeId) || typeof rev !== "number" || !Number.isInteger(rev) || rev < 0 || !draft) return { ok: false, message: UNREADABLE };
  if (new TextEncoder().encode(JSON.stringify(draft)).length > MAX_BYTES) return { ok: false, message: "This draft is too long to keep on the server." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_grading_draft", { p_trade: tradeId, p_body: draft as unknown as Json, p_rev: rev });
  if (!error && typeof data === "number") return { ok: true, rev: data };
  if (error?.code === "40001") {
    const cur = await supabase.from("grading_drafts").select("body, rev").eq("trade_id", tradeId).maybeSingle();
    if (cur.error) return { ok: false, message: AGAIN, retry: true };
    if (!cur.data) return { ok: false, conflict: { theirs: null, rev: 0 } };
    const theirs = parseDraft(cur.data.body);
    // An unreadable stored draft is never offered as "finished elsewhere": this one stays here.
    if (!theirs) return { ok: false, message: AGAIN };
    return { ok: false, conflict: { theirs, rev: cur.data.rev } };
  }
  // A trade gone or not yours, or the server unreachable: the draft stays in this browser. Only an
  // error the server didn't answer as a refusal (none raised by 0038 itself) is worth trying again.
  return { ok: false, message: AGAIN, retry: !error?.code || /^(08|53|57|40P)/.test(error.code) };
}

/**
 * Throws away the draft of one of your trades on the rev this device last synced (Discard draft):
 * a newer draft from another device is kept.
 */
export async function deleteGradingDraft(tradeId: unknown, rev: unknown): Promise<{ readonly ok: boolean }> {
  await requireUser("/grade");
  if (!isUuid(tradeId) || typeof rev !== "number" || !Number.isInteger(rev) || rev < 1) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_grading_draft", { p_trade: tradeId, p_rev: rev });
  return { ok: !error };
}

// The most trades `draftStatus` reads at once; the rest wait for the next page load.
const DRAFT_STATUS_MAX = 200;

/**
 * Which of these trades still exist (yours, removed or not), and which have a draft on the server: read only, for
 * pruning this browser's copies of drafts that were saved or discarded on another device (#200 review).
 * Null when it couldn't be read, so nothing is pruned on a guess.
 */
export async function draftStatus(tradeIds: unknown): Promise<{ readonly open: string[]; readonly drafted: string[] } | null> {
  // `open`: your trades that still exist, removed ones included (a removed trade can be restored).
  await requireUser("/grade");
  if (!Array.isArray(tradeIds)) return null;
  const ids = [...new Set(tradeIds.filter(isUuid))].slice(0, DRAFT_STATUS_MAX);
  if (!ids.length) return { open: [], drafted: [] };
  const supabase = await createClient();
  // RLS keeps both reads to your own rows: a trade that isn't yours reads as gone.
  const [trades, drafts] = await Promise.all([
    supabase.from("trades").select("id").in("id", ids),
    supabase.from("grading_drafts").select("trade_id").in("trade_id", ids),
  ]);
  if (trades.error || drafts.error || !trades.data || !drafts.data) return null;
  return { open: trades.data.map((t) => t.id), drafted: drafts.data.map((d) => d.trade_id) };
}
