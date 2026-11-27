import "server-only";
import { cache } from "react";
import { loadAccounts } from "@/lib/accounts/data";
import { requireUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";

export interface ImportRow {
  readonly id: string;
  readonly fileName: string;
  readonly accountName: string;
  /** ISO instant. */
  readonly createdAt: string;
  readonly added: number;
  readonly closesAdded: number;
  readonly skipped: number;
  readonly blocked: number;
  readonly undone: boolean;
  /** The newest import not yet undone: the only one Undo works on. */
  readonly undoable: boolean;
}

/** The user's imports, newest first (at most 200). Reads only. */
export const loadImports = cache(async (pathname: string): Promise<ImportRow[]> => {
  await requireUser(pathname);
  const supabase = await createClient();
  const [{ data, error }, accounts] = await Promise.all([
    supabase.from("imports").select("id, file_name, account_id, created_at, trades_added, closes_added, skipped, blocked, undone_at, seq").order("seq", { ascending: false }).limit(200),
    loadAccounts(),
  ]);
  if (error || !data) throw new Error("Could not read your imports");
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  const newestOpen = data.find((r) => r.undone_at === null)?.id;
  return data.map((r) => ({
    id: r.id,
    fileName: r.file_name,
    accountName: names.get(r.account_id) ?? "—",
    createdAt: r.created_at,
    added: r.trades_added,
    closesAdded: r.closes_added,
    skipped: r.skipped,
    blocked: r.blocked,
    undone: r.undone_at !== null,
    undoable: r.id === newestOpen,
  }));
});
