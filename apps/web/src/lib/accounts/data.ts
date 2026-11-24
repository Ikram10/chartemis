import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { rowToForm, isUuid } from "./mapping";
import type { AccountForm, AccountTypeOption } from "./model";

type RulesRow = Database["public"]["Tables"]["account_rules"]["Row"];

const typeOption = (t: { id: string; name: string; is_backtest: boolean }): AccountTypeOption => ({ id: t.id, name: t.name, isBacktest: t.is_backtest });

/** The user's account types, adding the five defaults the first time (Q14). RLS scopes every read. */
export async function loadAccountTypes(): Promise<AccountTypeOption[]> {
  const supabase = await createClient();
  const read = () => supabase.from("account_types").select("id, name, is_backtest, sort").order("sort").order("name");
  const first = await read();
  if (first.error) throw new Error("Could not load account types");
  if (first.data.length > 0) return first.data.map(typeOption);

  const seeded = await supabase.rpc("seed_account_types");
  if (seeded.error) throw new Error("Could not set up account types");
  const second = await read();
  if (second.error) throw new Error("Could not load account types");
  return second.data.map(typeOption);
}

/** PostgREST embeds a one-to-one row as an object, and older shapes as an array. */
const rulesOf = (embedded: unknown): RulesRow | null => (Array.isArray(embedded) ? ((embedded[0] as RulesRow | undefined) ?? null) : ((embedded as RulesRow | null) ?? null));

export async function loadAccounts(): Promise<AccountForm[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("accounts").select("*, account_rules(*)").order("status").order("created_at");
  if (error) throw new Error("Could not load accounts");
  return data.map(({ account_rules, ...row }) => rowToForm(row, rulesOf(account_rules)));
}

/** One of the user's accounts, or null if the id is malformed or isn't theirs. */
export async function loadAccount(id: string): Promise<AccountForm | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("accounts").select("*, account_rules(*)").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load the account");
  if (!data) return null;
  const { account_rules, ...row } = data;
  return rowToForm(row, rulesOf(account_rules));
}
