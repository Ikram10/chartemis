"use server";

/**
 * Save a backtest session's replay bookmark (N06, 0040 `save_session_bookmark`). The bookmark is read
 * here field by field and checked with core `bookmarkProblems` on your active instruments before the
 * database checks it again. Never a trade: a bookmark save writes nothing else.
 */
import { BOOKMARK_PROBLEMS, bookmarkProblems } from "@chartemis/core";
import { requireUser } from "@/lib/auth/user";
import { GENERIC } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { readBookmark } from "./bookmark-read";
import { isUuid } from "./input";

export type BookmarkResult = { readonly ok: true; readonly rev: number; readonly savedAt: string } | { readonly ok: false; readonly message: string; readonly conflict?: boolean };

const UNREADABLE = "That bookmark couldn't be read. Reload the page and try again.";
const STALE = "This bookmark was changed in another tab or on another device. Reload to see it, then save again.";

const REFUSALS: ReadonlySet<string> = new Set([...Object.values(BOOKMARK_PROBLEMS), "This session is archived. Restore it to change it."]);

/** 0040's own refusals (core's words and the archived session) pass through; anything else is generic. */
function message(error: { code?: string; message?: string }, refusals: ReadonlySet<string>): { message: string; conflict?: boolean } {
  const m = (error.message ?? "").trim();
  if (error.code === "40001") return { message: STALE, conflict: true };
  if (error.code === "23514" && refusals.has(m)) return { message: m };
  if (error.code === "P0002") return { message: "This session was removed. Reload the page.", conflict: true };
  if (error.code === "28000") return { message: "Your session has ended. Sign in again, then try once more." };
  return { message: GENERIC };
}

export async function saveBookmark(sessionId: unknown, rev: unknown, raw: unknown): Promise<BookmarkResult> {
  await requireUser("/backtest");
  if (typeof sessionId !== "string" || !isUuid(sessionId)) return { ok: false, message: UNREADABLE };
  if (typeof rev !== "number" || !Number.isInteger(rev) || rev < 0 || rev > 2_000_000_000) return { ok: false, message: UNREADABLE };
  const bookmark = readBookmark(raw);
  if (!bookmark) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  // The instruments the workbench offers: your active ones (RLS: yours only).
  const inst = await supabase.from("instruments").select("symbol").is("archived_at", null);
  if (inst.error) return { ok: false, message: GENERIC };
  const problems = bookmarkProblems(bookmark, inst.data.map((i) => i.symbol));
  const first = Object.values(problems)[0];
  if (first) return { ok: false, message: first };
  const { data, error } = await supabase.rpc("save_session_bookmark", { p_session: sessionId, p_rev: rev, p_body: bookmark as never });
  if (error || typeof data !== "number") {
    return { ok: false, ...message(error ?? {}, REFUSALS) };
  }
  return { ok: true, rev: data, savedAt: new Date().toISOString() };
}
