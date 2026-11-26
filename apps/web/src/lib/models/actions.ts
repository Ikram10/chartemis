"use server";

/**
 * The Models and tag library writes (3R-i-c). Each action takes unknown input from the browser,
 * checks the user, rebuilds the input field by field, calls one 0015 function, and maps a refusal
 * to plain words. Nothing is revalidated: the pages read per request, and the editor keeps its own
 * state, so a refresh never resets an edit in progress.
 */
import type { CreateFrom, CreateResult, SaveResult } from "@/components/models-next/store";
import { requireUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { parseId, parseIds, parseModelOps, parseRev, parseTagOps } from "./ops-input";
import { isSetupKey, isTemplateKey, modelPayloadFor, setupPayloadFor } from "./templates";

const GENERIC = "That didn't save. Check your connection and try again.";
const UNREADABLE = "That change couldn't be read. Reload the page and try again.";

type Refusal = { readonly ok: false; readonly conflict: boolean; readonly message: string };

/**
 * A database refusal in plain words. 0015 raises 23514 with messages we wrote, so those pass
 * through; a table check's own message (it names a constraint) and anything else become the
 * generic message. No other detail reaches the browser.
 */
function refused(error: { code?: string; message?: string }): Refusal {
  const m = (error.message ?? "").trim();
  if (error.code === "40001") return { ok: false, conflict: true, message: "This was changed in another tab or window. Reload to see the latest." };
  // A refusal won't save as it is, so like a conflict it stops the queue until the page is reloaded.
  if (error.code === "23514" && m && m.length <= 200 && !/constraint|violates|relation/i.test(m))
    return { ok: false, conflict: true, message: `${m.endsWith(".") ? m : `${m}.`} Reload to see what's saved.` };
  if (error.code === "23514" || error.code === "22023" || error.code === "22P02")
    return { ok: false, conflict: true, message: "That change was refused. Reload to see what's saved." };
  if (error.code === "23505") return { ok: false, conflict: true, message: "That name is already taken here. Reload to see what's saved." };
  if (error.code === "28000") return { ok: false, conflict: false, message: "Your session has ended. Sign in again, then try once more." };
  if (error.code === "P0002") return { ok: false, conflict: true, message: "This was removed in another tab or window. Reload the page." };
  return { ok: false, conflict: false, message: GENERIC };
}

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
