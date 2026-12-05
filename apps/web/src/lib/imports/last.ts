import "server-only";
import { requireUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";

/** When your newest live import ran (not undone, not into a backtest session); null with none or on a failed read. */
export async function loadLastImport(pathname: string): Promise<string | null> {
  await requireUser(pathname);
  const supabase = await createClient();
  const { data, error } = await supabase.from("imports").select("created_at").is("undone_at", null).is("backtest_session_id", null).order("created_at", { ascending: false }).limit(1);
  return error || !data?.length ? null : data[0]!.created_at;
}
