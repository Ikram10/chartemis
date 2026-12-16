import "server-only";

import type { BacktestBookmark } from "@chartemis/core";
import { createClient } from "@/lib/supabase/server";
import { readBookmark } from "./bookmark-read";

/** A session's stored bookmark (0040) with its rev; rev 0 when there is none yet. */
export interface StoredBookmark {
  readonly bookmark: BacktestBookmark | null;
  readonly rev: number;
  readonly savedAt: string | null;
  /** The read failed: nothing is shown, and a save asks for a reload first. */
  readonly failed?: boolean;
}

export const NO_BOOKMARK: StoredBookmark = { bookmark: null, rev: 0, savedAt: null };

/**
 * Read one session's bookmark (RLS: yours only). A body this app can't read shows no bookmark but keeps
 * its rev; a failed read is marked, so a save asks for a reload instead of meeting a newer bookmark.
 */
export async function loadBookmark(sessionId: string): Promise<StoredBookmark> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("backtest_bookmarks").select("body, rev, updated_at").eq("session_id", sessionId).maybeSingle();
  if (error) return { ...NO_BOOKMARK, failed: true };
  if (!data) return NO_BOOKMARK;
  return { bookmark: readBookmark(data.body), rev: data.rev, savedAt: data.updated_at };
}
