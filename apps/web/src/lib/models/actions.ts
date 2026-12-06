"use server";

/**
 * The Models and tag library writes (3R-i-c). Each action takes unknown input from the browser,
 * checks the user, rebuilds the input field by field, calls one 0015 function, and maps a refusal
 * to plain words. Only a setup revalidates (it may add trading settings, which the layout reads); the
 * pages read per request, and the editor keeps its own state, so a refresh never resets an edit.
 */
import { revalidatePath } from "next/cache";
import type { CreateFrom, CreateResult, SaveResult } from "@/components/models-next/store";
import { requireUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { GENERIC, refused, UNREADABLE, type Refusal } from "@/lib/supabase/refused";
import { parseId, parseIds, parseModelOps, parseRev, parseTagOps } from "./ops-input";
import { isSetupKey, isTemplateKey, modelPayloadFor, setupPayloadFor } from "./templates";

const unreadable = (): Refusal => ({ ok: false, conflict: true, message: UNREADABLE });

function revsOf(data: unknown): Record<string, number> {
  const revs = (data as { revs?: unknown } | null)?.revs;
  if (typeof revs !== "object" || revs === null) return {};
  return Object.fromEntries(Object.entries(revs).filter((e): e is [string, number] => typeof e[1] === "number"));
}

export async function applyModelOps(modelId: unknown, ops: unknown): Promise<SaveResult> {
  await requireUser("/models");
  const id = parseId(modelId);
  const parsed = parseModelOps(ops);
  if (!id || !parsed) return unreadable();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("apply_model_ops", { p_model: id, p_ops: parsed as unknown as Json });
  return error ? refused(error) : { ok: true, revs: revsOf(data) };
}

export async function applyTagOps(ops: unknown): Promise<SaveResult> {
  await requireUser("/settings/tags");
  const parsed = parseTagOps(ops);
  if (!parsed) return unreadable();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("apply_tag_ops", { p_ops: parsed as unknown as Json });
  return error ? refused(error) : { ok: true, revs: revsOf(data) };
}

const BLANK = {
  name: "New model",
  description: "",
  passMark: null,
  minR: null,
  templateKey: null,
  groups: [{ key: "rules", title: "Rules", graded: false, rules: [] }],
  categories: [],
};

/** A new model: blank, from a template, a copy of one of yours, or a whole setup. Returns its slug. */
export async function createModel(newId: unknown, from: unknown): Promise<CreateResult> {
  await requireUser("/models/new");
  const id = parseId(newId);
  const f = from as Partial<CreateFrom> | null;
  if (!id || typeof f !== "object" || f === null) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  let result: { data: string | null; error: { code?: string; message?: string } | null };
  if (f.kind === "blank") result = await supabase.rpc("create_model", { p_id: id, p_payload: BLANK as unknown as Json });
  else if (f.kind === "template" && isTemplateKey(f.key)) result = await supabase.rpc("create_model", { p_id: id, p_payload: modelPayloadFor(f.key) as unknown as Json });
  else if (f.kind === "duplicate") {
    const source = parseId(f.id);
    if (!source) return { ok: false, message: UNREADABLE };
    result = await supabase.rpc("duplicate_model", { p_source: source, p_id: id });
  } else if (f.kind === "setup" && isSetupKey(f.key)) result = await supabase.rpc("apply_setup", { p_payload: setupPayloadFor(f.key) as unknown as Json });
  else return { ok: false, message: UNREADABLE };
  if (result.error || !result.data) return { ok: false, message: result.error ? refused(result.error).message : GENERIC };
  // A setup may also add your trading settings: the settings pages and the top bar's session moon read them.
  if (f.kind === "setup") revalidatePath("/", "layout");
  return { ok: true, slug: result.data };
}

export async function setModelArchived(modelId: unknown, archived: unknown, rev: unknown): Promise<SaveResult> {
  await requireUser("/models");
  const id = parseId(modelId);
  const r = parseRev(rev);
  if (!id || typeof archived !== "boolean" || r === null) return unreadable();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_model_archived", { p_id: id, p_archived: archived, p_rev: r });
  return error || typeof data !== "number" ? refused(error ?? {}) : { ok: true, revs: { [id]: data } };
}

export async function reorderModels(ids: unknown): Promise<SaveResult> {
  await requireUser("/models");
  const parsed = parseIds(ids);
  if (!parsed) return unreadable();
  const supabase = await createClient();
  const { error } = await supabase.rpc("reorder_models", { p_ids: parsed });
  return error ? refused(error) : { ok: true, revs: {} };
}

export async function deleteModel(modelId: unknown): Promise<SaveResult> {
  await requireUser("/models");
  const id = parseId(modelId);
  if (!id) return unreadable();
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_model", { p_id: id });
  return error ? refused(error) : { ok: true, revs: {} };
}

const AUTO_CHECKS = new Set(["stop", "risk-cap", "window"]);

/** V1.1 P1-10 (0028): set or clear one rule's auto-check. One field, no rev, so it never conflicts. */
export async function setRuleAutoCheck(ruleId: unknown, autoCheck: unknown): Promise<SaveResult> {
  await requireUser("/models");
  const id = parseId(ruleId);
  if (!id || (autoCheck !== null && (typeof autoCheck !== "string" || !AUTO_CHECKS.has(autoCheck)))) return unreadable();
  const supabase = await createClient();
  // The generated type marks the argument non-null; 0028 takes null to clear.
  const { error } = await supabase.rpc("set_rule_auto_check", { p_rule: id, p_auto_check: autoCheck as string });
  if (error) return refused(error);
  revalidatePath("/grade", "layout");
  return { ok: true, revs: {} };
}
