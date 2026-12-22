import "server-only";
import { loadForUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { readAll } from "@/lib/trades/ledger";

/** How much room your screenshots take, from their stored sizes; null when they couldn't be read. */
export async function loadScreenshotSpace(pathname: string): Promise<{ readonly count: number; readonly bytes: number } | null> {
  const { data } = await loadForUser(pathname, async () => {
    const supabase = await createClient();
    return readAll<{ size_bytes: number }>((from, to) => supabase.from("attachments").select("size_bytes").order("id").range(from, to), 20_000);
  });
  return data && { count: data.length, bytes: data.reduce((sum, a) => sum + a.size_bytes, 0) };
}
