import "server-only";
import { requireUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";

/** When you last downloaded a backup (null: never), or "unread". It sits on your sign-in, not in a table. */
export async function loadLastBackup(pathname: string): Promise<string | null | "unread"> {
  await requireUser(pathname);
  const { data, error } = await (await createClient()).auth.getUser();
  if (error || !data.user) return "unread";
  const at: unknown = data.user.user_metadata.last_backup_at;
  return typeof at === "string" ? at : null;
}
