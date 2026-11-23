import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { isOnAllowlist } from "./allowlist-match";

/**
 * Looks the signed-in user up on the allowlist. Throws if the lookup itself fails, so an
 * outage is never mistaken for "not on the list".
 * More than one row can come back when both the gmail.com and googlemail.com spellings are listed.
 */
export async function checkAllowlist(
  supabase: SupabaseClient<Database>,
  email: string | null | undefined,
): Promise<boolean> {
  if (!email) return false;
  // RLS returns only this mailbox's rows: at most the gmail.com and googlemail.com spellings.
  const { data, error } = await supabase.from("allowlist").select("email").limit(2);
  if (error) throw new Error(`Allowlist check failed: ${error.message}`);
  return isOnAllowlist(email, data);
}
