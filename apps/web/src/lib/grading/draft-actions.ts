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
  | { readonly ok: false; readonly message: string };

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
    if (cur.error) return { ok: false, message: "Your draft couldn't be kept on the server just now." };
    if (!cur.data) return { ok: false, conflict: { theirs: null, rev: 0 } };
    const theirs = parseDraft(cur.data.body);
    // An unreadable stored draft is never offered as "finished elsewhere": this one stays here.
    if (!theirs) return { ok: false, message: "Your draft couldn't be kept on the server just now." };
    return { ok: false, conflict: { theirs, rev: cur.data.rev } };
  }
  // A trade gone or not yours, or the server unreachable: the draft stays in this browser.
  return { ok: false, message: "Your draft couldn't be kept on the server just now." };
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
