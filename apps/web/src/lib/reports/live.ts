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

const PAGE = 1000;
const MAX_DAYS = 10_000;

/**
 * The journal's pre-session scores (mood, sleep, confidence, 1–10) by day, for Mood & psychology.
 * Only days inside the range and with a score are read; a failed read throws.
 */
export async function dayScores(range: { readonly from?: string; readonly to?: string }): Promise<ReadonlyMap<string, { mood: number | null; sleep: number | null; confidence: number | null }>> {
  const supabase = await createClient();
  const out = new Map<string, { mood: number | null; sleep: number | null; confidence: number | null }>();
  for (let from = 0; from < MAX_DAYS; from += PAGE) {
    let q = supabase.from("daily_entries").select("day, mood, sleep, confidence").or("mood.not.is.null,sleep.not.is.null,confidence.not.is.null");
    if (range.from) q = q.gte("day", range.from);
    if (range.to) q = q.lte("day", range.to);
    const { data, error } = await q.order("day").range(from, from + PAGE - 1);
    if (error || !data) throw new Error("Could not read your journal");
    for (const d of data) out.set(d.day, { mood: d.mood, sleep: d.sleep, confidence: d.confidence });
    if (data.length < PAGE) return out;
  }
  // More days than the read allows: never a partial set presented as whole.
  throw new Error("Could not read your journal");
}

/** The recaps you have opened, as `weekly-YYYY-MM-DD` / `monthly-YYYY-MM-01` ids (0026). A failed read throws. */
export async function recapViews(): Promise<ReadonlySet<string>> {
  const supabase = await createClient();
  const LIMIT = 2000;
  const { data, error } = await supabase.from("recap_views").select("kind, period_start").order("period_start", { ascending: false }).limit(LIMIT + 1);
  // Past the limit the page says the views couldn't be read, rather than showing old recaps as New.
  if (error || !data || data.length > LIMIT) throw new Error("Could not read your recaps");
  return new Set(data.map((v) => `${v.kind}-${v.period_start}`));
}
