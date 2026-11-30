import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * Days with a journal entry inside the range (the Overview's "Logged days", trading or not), counted
 * on the server with no rows returned. Reads only, after the sign-in check (the dataset read); a
 * failed read throws, and the page leaves the row out.
 */
export async function journalDayCount(range: { readonly from?: string; readonly to?: string }): Promise<number> {
  const supabase = await createClient();
  let q = supabase.from("daily_entries").select("day", { count: "exact", head: true });
  if (range.from) q = q.gte("day", range.from);
  if (range.to) q = q.lte("day", range.to);
  const { count, error } = await q;
  if (error || count === null) throw new Error("Could not read your journal");
  return count;
}
