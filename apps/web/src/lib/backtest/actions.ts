"use server";

/**
 * Backtest session writes (Phase 6B, 0027). Each action checks the user, rebuilds the form field by
 * field, checks it with core `sessionProblems` on the user's own backtest accounts and models, and
 * calls one 0027 function. A refusal comes back in plain words.
 */
import { sessionProblems } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/user";
import type { Json } from "@/lib/supabase/database.types";
import { refused, UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { loadBacktest } from "./data";
import { isUuid, parseSessionForm, sessionPayloadOf } from "./input";

export type SessionResult = { readonly ok: true; readonly id: string; readonly rev: number } | { readonly ok: false; readonly message: string; readonly conflict?: boolean };

/** Save a new session (rev 0, with an id made once per form) or change one at its rev. */
export async function saveSession(form: unknown, id: unknown, rev: unknown): Promise<SessionResult> {
  await requireUser("/backtest");
  const parsed = parseSessionForm(form);
  if (!parsed || !isUuid(id) || typeof rev !== "number" || !Number.isInteger(rev) || rev < 0) return { ok: false, message: UNREADABLE };
  const payload = sessionPayloadOf(parsed);
  const problem = sessionProblems(payload)[0];
  if (problem) return { ok: false, message: problem };
  const data = await loadBacktest("/backtest");
  // The form may name only what the user has: a backtest account and a model of theirs.
  if (!data.accounts.some((a) => a.id === payload.account_id)) return { ok: false, message: "Choose a backtest account." };
  if (!data.models.some((m) => m.id === payload.model_id)) return { ok: false, message: "That model is no longer available. Reload the page." };
  const supabase = await createClient();
  const res = await supabase.rpc("save_backtest_session", { p_id: id, p: payload as unknown as Json, p_rev: rev });
  if (res.error || typeof res.data !== "number") {
    const r = refused(res.error ?? {});
    return { ok: false, message: r.message, conflict: r.conflict };
  }
  revalidatePath("/backtest", "layout");
  return { ok: true, id, rev: res.data };
}

/** Archive a session (read only, no new trades) or restore it. */
export async function setSessionArchived(id: unknown, archived: unknown, rev: unknown): Promise<SessionResult> {
  await requireUser("/backtest");
  if (!isUuid(id) || typeof archived !== "boolean" || typeof rev !== "number" || !Number.isInteger(rev) || rev < 1) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const res = await supabase.rpc("set_backtest_session_archived", { p_id: id, p_archived: archived, p_rev: rev });
  if (res.error || typeof res.data !== "number") {
    const r = refused(res.error ?? {});
    return { ok: false, message: r.message, conflict: r.conflict };
  }
  revalidatePath("/backtest", "layout");
  return { ok: true, id, rev: res.data };
}
