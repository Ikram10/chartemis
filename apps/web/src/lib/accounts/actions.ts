"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { isUuid, parseAccountInput, toSavePayload } from "./mapping";
import { isCleanText, NEW_ACCOUNT_ID, validateAccount } from "./model";
import { PROP_KINDS, validatePropTransaction, type PropKind } from "./prop";
import { MAX_SELECTED, SELECTION_COOKIE, serializeSelection } from "./selection";

export type ActionFailure = { readonly ok: false; readonly field?: string; readonly message: string };
export type ActionResult = { readonly ok: true } | ActionFailure;
/** Adding a type returns its id, so the form can select it straight away. */
export type AddTypeResult = { readonly ok: true; readonly id: string } | ActionFailure;

const GENERIC = "That didn't save. Check your connection and try again.";
const NAME_TAKEN = "An active account already uses this name. Rename one of them first.";
const GONE = "That account no longer exists.";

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

/** Which accounts the pages show. Only the user's own accounts can be chosen. */
export async function selectAccounts(value: unknown): Promise<ActionResult> {
  await requireUser("/");
  let chosen: string[] | "all";
  if (value === "all") chosen = "all";
  else if (Array.isArray(value) && value.length > 0 && value.length <= MAX_SELECTED && value.every(isUuid)) {
    const supabase = await createClient();
    const { data, error } = await supabase.from("accounts").select("id").in("id", value as string[]);
    if (error) return { ok: false, message: GENERIC };
    chosen = data.map((r) => r.id);
    if (!chosen.length) return { ok: false, message: GONE };
  } else return { ok: false, message: GENERIC };
  (await cookies()).set(SELECTION_COOKIE, serializeSelection(chosen), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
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
