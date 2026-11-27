import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * How many trades wait to be graded on these accounts (4C-ii, Today card): live, not archived, closed,
 * and not waiting for a pip value in another currency (Q115), the same trades the queue offers, less
 * those graded. Two head-only counts, so no rows are read. Null on a failed read (the line is optional).
 */
export async function countToGrade(accountIds: readonly string[]): Promise<number | null> {
  if (!accountIds.length) return 0;
  const supabase = await createClient();
  const [all, graded] = await Promise.all([
    supabase
      .from("trades")
      .select("id", { count: "exact", head: true })
      .in("account_id", [...accountIds])
      .is("archived_at", null)
      .eq("trade_type", "live")
      .not("closed_at", "is", null)
      .not("net", "is", null)
      .not("lots", "is", null)
      .neq("r_status", "no-pip-value"),
    supabase
      .from("trade_reviews")
      .select("trade_id, trades!inner(id)", { count: "exact", head: true })
      .in("trades.account_id", [...accountIds])
      .is("trades.archived_at", null)
      .eq("trades.trade_type", "live")
      .not("trades.closed_at", "is", null)
      .not("trades.net", "is", null)
      .not("trades.lots", "is", null)
      .neq("trades.r_status", "no-pip-value"),
  ]);
  if (all.error || graded.error || all.count === null || graded.count === null) return null;
  return Math.max(0, all.count - graded.count);
}
