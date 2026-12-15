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
import { isBacktestType } from "@/lib/accounts/selection";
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
 * Where each of these trades stands, read only, for pruning this browser's copies of drafts that were
 * saved or discarded on another device (#200 review). Null when it couldn't be read, so nothing is
 * pruned on a guess.
 * - `open`: yours, not removed, on a live account and in no backtest session: the drafts server sync covers.
 * - `kept`: yours but removed (it can be restored), backtest, or on an account whose type can't be read
 *   (fails closed): its draft is never pruned.
 * - anything else is gone or not yours.
 * - `drafted`: trades with a draft on the server.
 */
export async function draftStatus(tradeIds: unknown): Promise<{ readonly open: string[]; readonly kept: string[]; readonly drafted: string[] } | null> {
  await requireUser("/grade");
  if (!Array.isArray(tradeIds)) return null;
  const ids = [...new Set(tradeIds.filter(isUuid))].slice(0, DRAFT_STATUS_MAX);
  if (!ids.length) return { open: [], kept: [], drafted: [] };
  const supabase = await createClient();
  // RLS keeps every read to your own rows: a trade that isn't yours reads as gone.
  const [trades, drafts] = await Promise.all([
    supabase.from("trades").select("id, archived_at, backtest_session_id, accounts(account_types(is_backtest, category))").in("id", ids),
    supabase.from("grading_drafts").select("trade_id").in("trade_id", ids),
  ]);
  if (trades.error || drafts.error || !trades.data || !drafts.data) return null;
  const open: string[] = [];
  const kept: string[] = [];
  for (const t of trades.data) {
    const type = t.accounts?.account_types;
    const live = !!type && !isBacktestType({ isBacktest: type.is_backtest, category: type.category });
    (t.archived_at === null && t.backtest_session_id === null && live ? open : kept).push(t.id);
  }
  return { open, kept, drafted: drafts.data.map((d) => d.trade_id) };
}
