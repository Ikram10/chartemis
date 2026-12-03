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
import { isUuid, parseSessionForm, sessionPayloadOf } from "./input";

/** The embedded `account_types` row (one, or a one-row list) is a backtest type. */
const isBacktestRow = (v: unknown): boolean => {
  const row = Array.isArray(v) ? v[0] : v;
  return !!row && typeof row === "object" && (row as { is_backtest?: unknown }).is_backtest === true;
};

export type SessionResult = { readonly ok: true; readonly id: string; readonly rev: number } | { readonly ok: false; readonly message: string; readonly conflict?: boolean };

/** Save a new session (rev 0, with an id made once per form) or change one at its rev. */
export async function saveSession(form: unknown, id: unknown, rev: unknown): Promise<SessionResult> {
  await requireUser("/backtest");
  const parsed = parseSessionForm(form);
  if (!parsed || !isUuid(id) || typeof rev !== "number" || !Number.isInteger(rev) || rev < 0) return { ok: false, message: UNREADABLE };
  const payload = sessionPayloadOf(parsed);
  const problem = sessionProblems(payload)[0];
  if (problem) return { ok: false, message: problem };
  const supabase = await createClient();
  // Light checks for a plain message: the account is one of yours on a backtest type, the model is
  // yours (RLS). 0027 checks both again.
  const [account, model] = await Promise.all([
    supabase.from("accounts").select("id, account_types(is_backtest)").eq("id", payload.account_id).maybeSingle(),
    supabase.from("models").select("id").eq("id", payload.model_id).maybeSingle(),
  ]);
  if (account.error || model.error) return { ok: false, message: "Your accounts couldn't be read just now. Try again." };
  if (!account.data || !isBacktestRow(account.data.account_types)) return { ok: false, message: "Choose a backtest account." };
  if (!model.data) return { ok: false, message: "That model is no longer available. Reload the page." };
  const res = await supabase.rpc("save_backtest_session", { p_id: id, p: payload as unknown as Json, p_rev: rev });
  if (res.error || typeof res.data !== "number") {
    const r = refused(res.error ?? {});
    // A retried create whose first try saved (the reply was lost): the session is there, so it saved.
    if (rev === 0 && r.conflict) {
      const again = await supabase.from("backtest_sessions").select("rev, name").eq("id", id).maybeSingle();
      if (again.data && again.data.name === payload.name) {
        revalidatePath("/backtest", "layout");
        return { ok: true, id, rev: again.data.rev };
      }
    }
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
