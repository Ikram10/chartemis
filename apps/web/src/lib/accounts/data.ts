import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { rowToForm, isUuid } from "./mapping";
import type { AccountForm, AccountTypeOption } from "./model";
import type { PropKind, PropTransaction } from "./prop";
import { parseSelection, resolveSelection, SELECTION_COOKIE, type Selection, type SelectionValue } from "./selection";

type RulesRow = Database["public"]["Tables"]["account_rules"]["Row"];

const typeOption = (t: { id: string; name: string; is_backtest: boolean }): AccountTypeOption => ({ id: t.id, name: t.name, isBacktest: t.is_backtest });

/** The user's account types, adding the five defaults the first time (Q14). RLS scopes every read. */
export const loadAccountTypes = cache(async (): Promise<AccountTypeOption[]> => {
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
});

/** PostgREST embeds a one-to-one row as an object, and older shapes as an array. */
const rulesOf = (embedded: unknown): RulesRow | null => (Array.isArray(embedded) ? ((embedded[0] as RulesRow | undefined) ?? null) : ((embedded as RulesRow | null) ?? null));

/** Cached per request, so the Dashboard's sections share one fetch. */
export const loadAccounts = cache(async (): Promise<AccountForm[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("accounts").select("*, account_rules(*)").order("status").order("created_at");
  if (error) throw new Error("Could not load accounts");
  return data.map(({ account_rules, ...row }) => rowToForm(row, rulesOf(account_rules)));
});

/** One of the user's accounts, or null if the id is malformed or isn't theirs. */
export const loadAccount = cache(async (id: string): Promise<AccountForm | null> => {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("accounts").select("*, account_rules(*)").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load the account");
  if (!data) return null;
  const { account_rules, ...row } = data;
  return rowToForm(row, rulesOf(account_rules));
});

/** The user's accounts and the ones the pages show, from the selection cookie. */
export const loadSelection = cache(async (): Promise<{ accounts: AccountForm[]; value: SelectionValue; selection: Selection }> => {
  const [accounts, store] = await Promise.all([loadAccounts(), cookies()]);
  const value = parseSelection(store.get(SELECTION_COOKIE)?.value);
  const selection = resolveSelection(accounts, value);
  // A stale cookie (an id that no longer exists) shows as "all".
  return { accounts, value: selection.all ? "all" : selection.accounts.map((a) => a.id), selection };
});

export async function loadPropTransactions(accountId: string): Promise<PropTransaction[]> {
  if (!isUuid(accountId)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("prop_transactions").select("id, kind, amount, occurred_on, note").eq("account_id", accountId).order("occurred_on", { ascending: false });
  if (error) throw new Error("Could not load fees and payouts");
  return data.map((t) => ({ id: t.id, kind: t.kind as PropKind, amount: Number(t.amount), occurredOn: t.occurred_on, note: t.note }));
}
