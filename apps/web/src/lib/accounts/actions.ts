"use server";

import { blueprintProblems, LINE_BREAK } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { blueprintFromAccount, typeCategory } from "./blueprint-form";
import { loadAccount, loadAccountTypes } from "./data";
import { blueprintRulesColumns, isUuid, parseAccountInput, toSavePayload } from "./mapping";
import { isCleanText, NEW_ACCOUNT_ID, validateAccount } from "./model";
import { PROP_KINDS, validatePropTransaction, type PropKind } from "./prop";
import { isBacktestType, MAX_SELECTED, parseSelection, SELECTION_COOKIE, serializeSelection } from "./selection";

export type ActionFailure = { readonly ok: false; readonly field?: string; readonly message: string };
export type ActionResult = { readonly ok: true } | ActionFailure;
/** Creating an account returns its id, so the flow can open it. */
export type CreateAccountResult = { readonly ok: true; readonly id: string } | ActionFailure;
/** Adding a type returns its id, so the form can select it straight away. */
export type AddTypeResult = { readonly ok: true; readonly id: string } | ActionFailure;

const GENERIC = "That didn't save. Check your connection and try again.";
const NAME_TAKEN = "An active account already uses this name. Rename one of them first.";
const GONE = "That account no longer exists.";
/** A new account (Add account, Promote): the fix is a different name, not a rename elsewhere. */
const NEW_NAME_TAKEN = "An active account already uses this name. Choose another name.";

const SELECTION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
} as const;

/** After Promote, a selection that named the old account names the new one, so the Dashboard follows it. */
async function followPromotion(fromId: string, newId: string) {
  const store = await cookies();
  const value = parseSelection(store.get(SELECTION_COOKIE)?.value);
  if (value === "all" || !value.includes(fromId)) return;
  const next = [...new Set(value.map((id) => (id === fromId ? newId : id)))];
  store.set(SELECTION_COOKIE, serializeSelection(next), SELECTION_COOKIE_OPTIONS);
}

const refresh = () => {
  revalidatePath("/settings", "layout");
  revalidatePath("/models", "layout");
  revalidatePath("/");
};

/** A database refusal as a message the user can act on. Its detail never reaches the browser. */
function refused(error: { code?: string; message?: string }): ActionResult {
  if (error.code === "23505") return { ok: false, field: "name", message: NAME_TAKEN };
  if (error.code === "23503") return { ok: false, field: "type", message: "Choose an account type." };
  if (error.code === "P0002") return { ok: false, message: GONE };
  if (error.message === "Unknown time zone") return { ok: false, field: "dailyZone", message: "Choose a time zone." };
  if (error.message === "Archived account") return { ok: false, message: "An archived account can only be renamed. Restore it to change anything else." };
  if (error.code === "23514" || error.code?.startsWith("22")) return { ok: false, message: "One of these values wasn't accepted. Check the form and try again." };
  return { ok: false, message: GENERIC };
}

/** Every action is its own entry point: check the session first, then the input. */
export async function saveAccount(input: unknown): Promise<ActionResult> {
  const user = await requireUser("/settings/accounts");
  const form = parseAccountInput(input, user.id);
  if (!form) return { ok: false, message: "That form couldn't be read. Reload the page and try again." };
  const firstError = validateAccount(form).find((i) => i.level === "error");
  if (firstError) return { ok: false, field: firstError.field, message: firstError.message };

  const { account, rules } = toSavePayload(form);
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_account", {
    p_account: account,
    p_rules: rules,
    ...(form.id === NEW_ACCOUNT_ID ? {} : { p_id: form.id }),
  });
  if (error) return refused(error);
  refresh();
  return { ok: true };
}

/** Add account (3R-ii-b): a new account from the three-step flow. Returns its id. */
export async function createAccount(input: unknown): Promise<CreateAccountResult> {
  const user = await requireUser("/settings/accounts/add");
  const form = parseAccountInput(input, user.id);
  if (!form || form.id !== NEW_ACCOUNT_ID) return { ok: false, message: "That form couldn't be read. Reload the page and try again." };
  const firstError = validateAccount(form).find((i) => i.level === "error");
  if (firstError) return { ok: false, field: firstError.field, message: firstError.message };
  const { account, rules } = toSavePayload(form);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_account", { p_account: account, p_rules: rules });
  if (error?.code === "23505") return { ok: false, field: "name", message: NEW_NAME_TAKEN };
  if (error || typeof data !== "string") return refused(error ?? {}) as ActionFailure;
  refresh();
  return { ok: true, id: data };
}

/**
 * Promote (D2): the next stage, created from the prefilled flow, and the old account archived in
 * the same step (0017 `promote_account`). Returns the new account's id.
 */
export async function promoteAccount(fromId: unknown, input: unknown): Promise<CreateAccountResult> {
  const user = await requireUser("/settings/accounts");
  const form = parseAccountInput(input, user.id);
  if (!isUuid(fromId) || !form || form.id !== NEW_ACCOUNT_ID) return { ok: false, message: "That form couldn't be read. Reload the page and try again." };
  const firstError = validateAccount(form).find((i) => i.level === "error");
  if (firstError) return { ok: false, field: firstError.field, message: firstError.message };
  const { account, rules } = toSavePayload(form);
  const supabase = await createClient();
  // Promote is for prop accounts only, as the account page offers it.
  const [from, types] = await Promise.all([loadAccount(fromId), loadAccountTypes()]);
  const fromType = from ? types.find((t) => t.id === from.typeId) : undefined;
  if (!from || from.status !== "active") return { ok: false, message: "That account can't be promoted. Reload the page." };
  if (!fromType || !["prop_challenge", "prop_funded"].includes(typeCategory(fromType))) return { ok: false, message: "Only prop accounts can be promoted." };
  const { data, error } = await supabase.rpc("promote_account", { p_from: fromId, p_account: account, p_rules: rules });
  if (error || typeof data !== "string") {
    // Our own refusals (archived, currency) are written for people; pass them through.
    if (error?.code === "23514" && error.message && !/constraint|violates/i.test(error.message)) return { ok: false, message: error.message };
    if (error?.code === "23505") return { ok: false, field: "name", message: NEW_NAME_TAKEN };
    return refused(error ?? {}) as ActionFailure;
  }
  await followPromotion(fromId, data);
  refresh();
  return { ok: true, id: data };
}

export type BlueprintResult = { readonly ok: true } | { readonly ok: false; readonly message: string };
const blueprintRefused = (error: { code?: string; message?: string }): BlueprintResult =>
  error.code === "23514" && error.message && !/constraint|violates/i.test(error.message)
    ? { ok: false, message: error.message }
    : error.code === "P0002"
      ? { ok: false, message: "That no longer exists. Reload the page." }
      : { ok: false, message: GENERIC };

/**
 * Save as blueprint: built on the server from the saved account (its type's category, firm,
 * currency, size, breakeven band and limits), never from what the browser sends. `id` makes a
 * double click save one blueprint.
 */
export async function saveBlueprint(accountId: unknown, name: unknown, id: unknown): Promise<BlueprintResult> {
  await requireUser("/settings/accounts");
  if (!isUuid(accountId) || !isUuid(id) || typeof name !== "string" || !name.trim() || name.trim().length > 80 || !isCleanText(name) || LINE_BREAK.test(name))
    return { ok: false, message: "Give the blueprint a name of up to 80 characters." };
  const [account, types] = await Promise.all([loadAccount(accountId), loadAccountTypes()]);
  if (!account) return { ok: false, message: GONE };
  const b = blueprintFromAccount(account, types, name, id);
  // Core's words first; 0017 refuses the same, as a backstop.
  const problem = blueprintProblems(b.rules, b.size)[0];
  if (problem) return { ok: false, message: `This account's rules can't be saved as a blueprint: ${problem}` };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_blueprint", {
    p_id: id,
    p: {
      name: b.name,
      category: b.category,
      firm: b.firm,
      currency: b.currency,
      size: b.size,
      breakeven_r: b.breakevenR,
      rules: blueprintRulesColumns(account.rules),
      from_account_id: account.id,
    },
  });
  if (error) return blueprintRefused(error);
  revalidatePath("/settings/accounts", "layout");
  return { ok: true };
}

export async function renameBlueprint(id: unknown, name: unknown): Promise<BlueprintResult> {
  await requireUser("/settings/accounts/add");
  if (!isUuid(id) || typeof name !== "string" || !name.trim() || name.trim().length > 80 || !isCleanText(name) || LINE_BREAK.test(name))
    return { ok: false, message: "Give the blueprint a name of up to 80 characters." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("rename_blueprint", { p_id: id, p_name: name.trim() });
  if (error) return blueprintRefused(error);
  revalidatePath("/settings/accounts", "layout");
  return { ok: true };
}

export async function deleteBlueprint(id: unknown): Promise<BlueprintResult> {
  await requireUser("/settings/accounts/add");
  if (!isUuid(id)) return { ok: false, message: GENERIC };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_blueprint", { p_id: id });
  if (error) return blueprintRefused(error);
  revalidatePath("/settings/accounts", "layout");
  return { ok: true };
}

export async function setAccountStatus(id: unknown, status: unknown): Promise<ActionResult> {
  await requireUser("/settings/accounts");
  if (!isUuid(id) || (status !== "active" && status !== "archived")) return { ok: false, message: GENERIC };
  const supabase = await createClient();
  const { data, error } = await supabase.from("accounts").update({ status }).eq("id", id).select("id");
  // Q84: restoring an account whose name is now in use asks for a new name.
  if (error?.code === "23505") return { ok: false, message: "An active account already uses this name. Open this account, rename it, then restore it." };
  if (error) return refused(error);
  if (!data.length) return { ok: false, message: GONE };
  refresh();
  return { ok: true };
}

/** Q89: the one edit an archived account allows. */
export async function renameAccount(id: unknown, name: unknown): Promise<ActionResult> {
  await requireUser("/settings/accounts");
  const clean = typeof name === "string" ? name.trim() : "";
  if (!isUuid(id)) return { ok: false, message: GENERIC };
  if (!clean) return { ok: false, field: "name", message: "Give the account a name." };
  if (clean.length > 80 || !isCleanText(clean)) return { ok: false, field: "name", message: "Use a shorter name, at most 80 characters." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("accounts").update({ name: clean }).eq("id", id).select("id");
  if (error) return refused(error);
  if (!data.length) return { ok: false, message: GONE };
  refresh();
  return { ok: true };
}

const cleanTypeName = (name: unknown): { name: string } | { problem: string } => {
  const clean = typeof name === "string" ? name.trim() : "";
  if (!clean) return { problem: "Give the type a name." };
  if (clean.length > 60 || !isCleanText(clean)) return { problem: "A type name can be at most 60 characters." };
  return { name: clean };
};

export async function addAccountType(name: unknown, isBacktest: unknown): Promise<AddTypeResult> {
  const user = await requireUser("/settings/accounts");
  const parsed = cleanTypeName(name);
  if ("problem" in parsed) return { ok: false, field: "name", message: parsed.problem };
  if (typeof isBacktest !== "boolean") return { ok: false, message: GENERIC };
  const supabase = await createClient();
  const { count, error: countError } = await supabase.from("account_types").select("id", { count: "exact", head: true });
  if (countError) return { ok: false, message: GENERIC };
  const { data, error } = await supabase.from("account_types").insert({ user_id: user.id, name: parsed.name, is_backtest: isBacktest, sort: (count ?? 0) + 1 }).select("id").single();
  if (error?.code === "23505") return { ok: false, field: "name", message: "You already have a type with this name." };
  if (error || !data) return { ok: false, message: GENERIC };
  refresh();
  return { ok: true, id: data.id };
}

export async function renameAccountType(id: unknown, name: unknown): Promise<ActionResult> {
  await requireUser("/settings/accounts");
  if (!isUuid(id)) return { ok: false, message: GENERIC };
  const parsed = cleanTypeName(name);
  if ("problem" in parsed) return { ok: false, field: "name", message: parsed.problem };
  const supabase = await createClient();
  const { data, error } = await supabase.from("account_types").update({ name: parsed.name }).eq("id", id).select("id");
  if (error?.code === "23505") return { ok: false, field: "name", message: "You already have a type with this name." };
  if (error) return { ok: false, message: GENERIC };
  if (!data.length) return { ok: false, message: "That type no longer exists." };
  refresh();
  return { ok: true };
}

export async function saveBreakevens(input: unknown): Promise<ActionResult> {
  await requireUser("/settings/trading");
  if (!Array.isArray(input) || input.length === 0 || input.length > 200) return { ok: false, message: GENERIC };
  const rows: { id: string; breakeven_r: number }[] = [];
  for (const row of input as unknown[]) {
    const { id, breakevenR } = (row ?? {}) as { id?: unknown; breakevenR?: unknown };
    if (!isUuid(id) || typeof breakevenR !== "number") return { ok: false, message: GENERIC };
    if (!(breakevenR >= 0 && breakevenR <= 1) || Number(breakevenR.toFixed(3)) !== breakevenR) return { ok: false, field: id, message: "Breakeven must be between 0 and 1R, with at most 3 decimals." };
    rows.push({ id, breakeven_r: breakevenR });
  }
  const supabase = await createClient();
  // One transaction: all thresholds save, or none do.
  const { error } = await supabase.rpc("save_breakevens", { p_rows: rows });
  if (error) return refused(error);
  refresh();
  return { ok: true };
}

/**
 * Which accounts the pages show. Only the user's own live accounts can be chosen: a backtest account
 * is left out here too (V1.2 P0-1), though `loadSelection` would ignore it anyway.
 */
export async function selectAccounts(value: unknown): Promise<ActionResult> {
  await requireUser("/");
  let chosen: string[] | "all";
  if (value === "all") chosen = "all";
  else if (Array.isArray(value) && value.length > 0 && value.length <= MAX_SELECTED && value.every(isUuid)) {
    const supabase = await createClient();
    const { data, error } = await supabase.from("accounts").select("id, account_types(is_backtest, category)").in("id", value as string[]);
    if (error) return { ok: false, message: GENERIC };
    // PostgREST embeds the one type as an object (older shapes as a one-row list); a missing type is never chosen.
    const typeOf = (v: unknown) => (Array.isArray(v) ? v[0] : v) as { is_backtest?: unknown; category?: unknown } | null | undefined;
    chosen = data.flatMap((r) => {
      const t = typeOf(r.account_types);
      return t && !isBacktestType({ isBacktest: t.is_backtest === true, category: typeof t.category === "string" ? t.category : null }) ? [r.id] : [];
    });
    if (!chosen.length) return { ok: false, message: data.length ? "Backtest accounts are shown under Backtesting, not here." : GONE };
  } else return { ok: false, message: GENERIC };
  (await cookies()).set(SELECTION_COOKIE, serializeSelection(chosen), SELECTION_COOKIE_OPTIONS);
  revalidatePath("/");
  revalidatePath("/models", "layout");
  return { ok: true };
}

/** Rebuilds a fee, reset or payout from known fields. */
function parseProp(input: unknown): { kind: PropKind; amount: number; occurred_on: string; note: string } | { problem: ActionResult } {
  const v = (input ?? {}) as Record<string, unknown>;
  if (!PROP_KINDS.some((k) => k.value === v.kind) || typeof v.amount !== "number" || typeof v.occurredOn !== "string" || typeof v.note !== "string") {
    return { problem: { ok: false, message: "That entry couldn't be read. Reload the page and try again." } };
  }
  const draft = { kind: v.kind as PropKind, amount: v.amount, occurredOn: v.occurredOn, note: v.note.trim() };
  const issue = validatePropTransaction(draft)[0];
  if (issue) return { problem: { ok: false, field: issue.field, message: issue.message } };
  return { kind: draft.kind, amount: draft.amount, occurred_on: draft.occurredOn, note: draft.note };
}

export async function addPropTransaction(accountId: unknown, input: unknown): Promise<ActionResult> {
  const user = await requireUser("/settings/accounts");
  if (!isUuid(accountId)) return { ok: false, message: GENERIC };
  const parsed = parseProp(input);
  if ("problem" in parsed) return parsed.problem;
  const supabase = await createClient();
  const { error } = await supabase.from("prop_transactions").insert({ ...parsed, account_id: accountId, user_id: user.id });
  if (error?.code === "23503") return { ok: false, message: GONE };
  if (error) return refused(error);
  refresh();
  return { ok: true };
}

export async function updatePropTransaction(id: unknown, input: unknown): Promise<ActionResult> {
  await requireUser("/settings/accounts");
  if (!isUuid(id)) return { ok: false, message: GENERIC };
  const parsed = parseProp(input);
  if ("problem" in parsed) return parsed.problem;
  const supabase = await createClient();
  const { data, error } = await supabase.from("prop_transactions").update(parsed).eq("id", id).select("id");
  if (error) return refused(error);
  if (!data.length) return { ok: false, message: "That entry no longer exists." };
  refresh();
  return { ok: true };
}

export async function deletePropTransaction(id: unknown): Promise<ActionResult> {
  await requireUser("/settings/accounts");
  if (!isUuid(id)) return { ok: false, message: GENERIC };
  const supabase = await createClient();
  const { data, error } = await supabase.from("prop_transactions").delete().eq("id", id).select("id");
  if (error) return refused(error);
  if (!data.length) return { ok: false, message: "That entry no longer exists." };
  refresh();
  return { ok: true };
}
