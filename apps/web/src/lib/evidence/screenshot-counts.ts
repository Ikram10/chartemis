import "server-only";
import { unstable_rethrow } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** At most this many trades' counts per sheet: the first rows as the sheet lists them; any further row shows no count. */
export const MAX_SCREENSHOT_IDS = 200;

/**
 * Screenshots per trade for the Evidence sheet (N05): one count read of `attachments` for the listed
 * live trades (ids only, no signed links), as the weekly review reads them. Undefined when the read
 * fails, so the sheet leaves the column out rather than saying "no screenshot".
 */
export async function screenshotCounts(ids: readonly string[]): Promise<Readonly<Record<string, number>> | undefined> {
  const wanted = [...new Set(ids)].slice(0, MAX_SCREENSHOT_IDS);
  if (!wanted.length) return {};
  try {
    const db = await createClient();
    const { data, error } = await db
      .from("trades")
      .select("id, attachments(count)")
      .in("id", wanted)
      .eq("trade_type", "live")
      .is("archived_at", null)
      .is("backtest_session_id", null);
    if (error || !data) return undefined;
    return Object.fromEntries(data.map((row) => [row.id, row.attachments[0]?.count ?? 0]));
  } catch (e) {
    // A thrown read (client or network) only leaves the column out, never the page.
    unstable_rethrow(e);
    return undefined;
  }
}
