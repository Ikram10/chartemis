import "server-only";
import { createClient } from "@/lib/supabase/server";

export { liveDashboardFigures } from "./live-figures";

/** Days with a journal entry in one month (the calendar's note icon). Reads only, after the sign-in check. */
export async function journaledDays(year: number, month: number): Promise<ReadonlySet<string>> {
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const to = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const supabase = await createClient();
  const { data, error } = await supabase.from("daily_entries").select("day").gte("day", from).lte("day", to).order("day").limit(40);
  if (error || !data) throw new Error("Could not read your journal");
  return new Set(data.map((d) => d.day));
}
