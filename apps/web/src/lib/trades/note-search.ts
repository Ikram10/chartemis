"use server";

import { requireUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { HISTORY_LIMIT } from "./history-read";
import { readAll } from "./ledger";

/** Past these the search says it couldn't look, rather than quietly leaving words out. */
const MAX_WORDS = 20;
const MAX_LENGTH = 200;

/**
 * The trades whose note holds each word (title or text, any case), for the Trades table's search, so
 * the table never loads every note. Yours only (RLS), notes in the trash left out. Null when it couldn't be read.
 */
export async function searchTradeNotes(words: unknown): Promise<Record<string, string[]> | null> {
  await requireUser("/trades");
  if (!Array.isArray(words)) return null;
  if (words.length > MAX_WORDS || !words.every((w): w is string => typeof w === "string" && w.length > 0 && w.length <= MAX_LENGTH)) return null;
  const asked = [...new Set(words)];
  const supabase = await createClient();
  const found = await Promise.all(
    asked.map(async (word) => {
      // PostgREST reads `*` as "anything", with no way to escape it: ask for any one character there, then check the text.
      const starred = word.includes("*");
      const pattern = `%${word.replace(/[\\%_]/g, "\\$&").replaceAll("*", "_")}%`;
      const holds = (n: { readonly title: string | null; readonly search_text: string | null }) => [n.title, n.search_text].some((v) => v?.toLowerCase().includes(word.toLowerCase()));
      const parts = await Promise.all(
        (["title", "search_text"] as const).map((column) =>
          readAll((f, t) =>
            supabase.from("notes").select((starred ? "trade_id, title, search_text" : "trade_id") as "trade_id, title, search_text").not("trade_id", "is", null).is("trashed_at", null).ilike(column, pattern).order("id").range(f, t), HISTORY_LIMIT),
        ),
      );
      if (parts.some((p) => p === null)) return null;
      return [word, [...new Set(parts.flatMap((p) => p!.filter((n) => !starred || holds(n)).map((n) => n.trade_id!)))]] as [string, string[]];
    }),
  );
  return found.some((f) => f === null) ? null : Object.fromEntries(found.map((f) => f!));
}
