import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { assertAllowedUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { ACCOUNT_CATEGORIES, type AccountCategory } from "@chartemis/core";
import { formToRules, type MyBlueprint } from "./blueprint-form";
import { rowToForm, isUuid, rulesToFirm, type RulesColumns } from "./mapping";
import type { AccountForm, AccountTypeOption, Currency } from "./model";
import type { PropKind, PropTransaction } from "./prop";
import { liveAccountsOf, parseSelection, resolveSelection, SELECTION_COOKIE, type Selection, type SelectionValue } from "./selection";

type RulesRow = Database["public"]["Tables"]["account_rules"]["Row"];

const asCategory = (c: string): AccountCategory => ((ACCOUNT_CATEGORIES as readonly string[]).includes(c) ? (c as AccountCategory) : "custom");
const typeOption = (t: { id: string; name: string; is_backtest: boolean; category: string }): AccountTypeOption => ({ id: t.id, name: t.name, isBacktest: t.is_backtest, category: asCategory(t.category) });

/** The user's account types as they are, never seeded (for `loadSelection`). RLS scopes the read. */
export const readAccountTypes = cache(async (): Promise<AccountTypeOption[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("account_types").select("id, name, is_backtest, sort, category").order("sort").order("name");
  if (error) throw new Error("Could not load account types");
  return data.map(typeOption);
});

/** The user's account types, adding the five defaults the first time (Q14). RLS scopes every read. */
export const loadAccountTypes = cache(async (): Promise<AccountTypeOption[]> => {
  const supabase = await createClient();
  const read = (from = supabase) => from.from("account_types").select("id, name, is_backtest, sort, category").order("sort").order("name");
  const first = await read();
  if (first.error) throw new Error("Could not load account types");
  if (first.data.length > 0) return first.data.map(typeOption);

  // The seed is a write: only after the sign-in and allowlist check (as the models seed).
  await assertAllowedUser();
  const seeded = await supabase.rpc("seed_account_types");
  if (seeded.error) throw new Error("Could not set up account types");
  const second = await read(await createClient({ fresh: true }));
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

/**
 * The user's accounts and the ones the pages show, from the selection cookie.
 * - `accounts`: every account, backtest ones included (a trade's own account, grading by id, onboarding).
 * - `liveAccounts`: the ones the header's selector lists; never a backtest account (V1.2 P0-1).
 * - `selection`: made from `liveAccounts` only, so a page that reads it never holds a backtest trade.
 */
export const loadSelection = cache(async (): Promise<{ accounts: AccountForm[]; liveAccounts: AccountForm[]; value: SelectionValue; selection: Selection }> => {
  // The types are read beside the accounts, read only: `loadAccountTypes` seeds on a first visit (a
  // write), which never runs from here. A user with accounts always has their types.
  const [accounts, types, store] = await Promise.all([loadAccounts(), readAccountTypes(), cookies()]);
  const liveAccounts = liveAccountsOf(accounts, types);
  const value = parseSelection(store.get(SELECTION_COOKIE)?.value);
  const selection = resolveSelection(liveAccounts, value);
  // A stale cookie (an id that no longer exists, or a backtest account) shows as "all".
  return { accounts, liveAccounts, value: selection.all ? "all" : selection.accounts.map((a) => a.id), selection };
});

/** Your saved blueprints (0017), newest last. Their limits map to the form as an account's do. */
export const loadBlueprints = cache(async (): Promise<MyBlueprint[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("account_blueprints")
    .select("id, name, category, firm, currency, size, breakeven_r, rules, from_account_id")
    .order("created_at")
    .limit(200);
  if (error) throw new Error("Could not load your blueprints");
  return data.map((b) => ({
    id: b.id,
    name: b.name,
    category: asCategory(b.category),
    firm: b.firm,
    currency: b.currency as Currency,
    size: Number(b.size),
    breakevenR: Number(b.breakeven_r),
    rules: formToRules(rulesToFirm(b.rules as RulesColumns)),
    fromAccountId: b.from_account_id,
  }));
});

export async function loadPropTransactions(accountId: string): Promise<PropTransaction[]> {
  if (!isUuid(accountId)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("prop_transactions").select("id, kind, amount, occurred_on, note").eq("account_id", accountId).order("occurred_on", { ascending: false });
  if (error) throw new Error("Could not load fees and payouts");
  return data.map((t) => ({ id: t.id, kind: t.kind as PropKind, amount: Number(t.amount), occurredOn: t.occurred_on, note: t.note }));
}
