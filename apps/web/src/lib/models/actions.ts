"use server";

import { isUnchanged, strategyProblems, type StrategyContent } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { loadModelsFor } from "./data";
import { parseNote, parseStrategyContent } from "./draft-input";
import { isModelSlug, modelOfSlug, type ModelSlug } from "./slugs";

export type DraftResult = { readonly ok: true } | { readonly ok: false; readonly message: string };
export type PublishActionResult = { readonly ok: true; readonly number: number } | { readonly ok: false; readonly message: string };

const GENERIC = "That didn't save. Check your connection and try again.";
const UNREADABLE = "That draft couldn't be read. Reload the page and try again.";
const STALE = "This model changed in another tab or window. Reload the page to see the latest version before editing.";

/**
 * A database refusal in plain words. The definer functions of 0012 and 0013 raise 23514 with
 * messages we wrote, so those pass through; a table check's own message (it names the constraint)
 * and anything else become the generic message. No other detail reaches the browser.
 */
function refused(error: { code?: string; message?: string }): { ok: false; message: string } {
  const m = (error.message ?? "").trim();
  if (error.code === "23514" && m && m.length <= 200 && !/constraint|violates|relation/i.test(m)) return { ok: false, message: m.endsWith(".") ? m : `${m}.` };
  if (error.code === "28000") return { ok: false, message: "Your session has ended. Sign in again, then try once more." };
  if (error.code === "P0002") return { ok: false, message: "That draft no longer exists. Reload the page." };
  return { ok: false, message: GENERIC };
}

const refresh = (slug: ModelSlug) => revalidatePath(`/models/${slug}`, "layout");

/** The user's model row (row-level security scopes it), found by the slug's model. */
async function strategyIdOf(slug: ModelSlug): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("strategies").select("id").eq("model", modelOfSlug(slug)).maybeSingle();
  return error || !data ? null : data.id;
}

/** The latest published version number, and the open draft (with the number it was copied from), if any. */
async function stateOf(strategyId: string): Promise<{ latest: number; draft: { id: string; basedOn: number | null } | null } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("strategy_versions").select("id, status, number, based_on_id").eq("strategy_id", strategyId);
  if (error || !data) return null;
  const published = data.filter((v) => v.status === "published");
  const latest = Math.max(0, ...published.map((v) => v.number ?? 0));
  const d = data.find((v) => v.status === "draft");
  return { latest, draft: d ? { id: d.id, basedOn: published.find((v) => v.id === d.based_on_id)?.number ?? null } : null };
}

/**
 * Writes the draft in one call, starting it first if there is none (a copy of the current version).
 * Refuses when the editor was opened on an older version than the current one, or when the open
 * draft was copied from another version, so a stale tab can't overwrite a newer publish (review M1, M2).
 * An unchanged save with no draft writes nothing, so no empty draft appears.
 */
async function writeDraft(
  slug: ModelSlug,
  content: StrategyContent,
  expectedBase: number,
  unchanged: boolean,
): Promise<{ ok: true; id: string | null } | { ok: false; message: string }> {
  const strategy = await strategyIdOf(slug);
  if (!strategy) return { ok: false, message: GENERIC };
  const state = await stateOf(strategy);
  if (!state) return { ok: false, message: GENERIC };
  if (state.latest !== expectedBase || (state.draft && state.draft.basedOn !== expectedBase)) return { ok: false, message: STALE };
  if (!state.draft && unchanged) return { ok: true, id: null };

  const supabase = await createClient();
  let id = state.draft?.id;
  if (!id) {
    const started = await supabase.rpc("start_draft", { p_strategy: strategy });
    if (started.error) return refused(started.error);
    id = started.data;
  }
  const saved = await supabase.rpc("save_draft", { p_version: id, p_content: content as unknown as Json });
  if (saved.error) return refused(saved.error);
  return { ok: true, id };
}

const expected = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : null);

/** Every action is its own entry point: check the session, then rebuild the input. */
async function entry(slug: unknown, content: unknown, base: unknown): Promise<{ slug: ModelSlug; content: StrategyContent; base: number } | null> {
  if (typeof slug !== "string" || !isModelSlug(slug)) return null;
  await requireUser(`/models/${slug}/edit`);
  const parsed = parseStrategyContent(content, modelOfSlug(slug));
  const b = expected(base);
  return parsed && b ? { slug, content: parsed, base: b } : null;
}

/** The model's current published content, for the no-change check. */
async function currentContent(slug: ModelSlug): Promise<{ content: StrategyContent; taxonomy: Awaited<ReturnType<typeof loadModelsFor>>["taxonomy"] } | null> {
  const { models, taxonomy } = await loadModelsFor(`/models/${slug}/edit`);
  const current = models.find((m) => m.slug === slug);
  return current ? { content: current.content, taxonomy } : null;
}

export async function saveDraft(slug: unknown, content: unknown, expectedBase: unknown): Promise<DraftResult> {
  const input = await entry(slug, content, expectedBase);
  if (!input) return { ok: false, message: UNREADABLE };
  const current = await currentContent(input.slug);
  if (!current) return { ok: false, message: GENERIC };
  const written = await writeDraft(input.slug, input.content, input.base, isUnchanged(current.content, input.content));
  if (!written.ok) return written;
  refresh(input.slug);
  return { ok: true };
}

/**
 * Saves the draft, checks it against the current version and the latest taxonomy (no empty diff,
 * none of the core problems), then publishes it. 0013's publish_draft checks the rules again and
 * locks the version.
 */
export async function publishDraft(slug: unknown, content: unknown, note: unknown, expectedBase: unknown): Promise<PublishActionResult> {
  const input = await entry(slug, content, expectedBase);
  if (!input) return { ok: false, message: UNREADABLE };
  const changeNote = parseNote(note);
  if (!changeNote) return { ok: false, message: "Add a change note of up to 1,000 characters." };

  const current = await currentContent(input.slug);
  if (!current) return { ok: false, message: GENERIC };
  if (isUnchanged(current.content, input.content)) return { ok: false, message: "Nothing has changed since the published version." };
  const problems = strategyProblems(input.content, current.taxonomy);
  if (problems.length) return { ok: false, message: `Fix the draft first: ${problems[0]}.` };

  const written = await writeDraft(input.slug, input.content, input.base, false);
  if (!written.ok) return written;
  const supabase = await createClient();
  const published = await supabase.rpc("publish_draft", { p_version: written.id!, p_note: changeNote });
  if (published.error) {
    refresh(input.slug);
    const r = refused(published.error);
    return { ok: false, message: `${r.message} Your draft is saved.` };
  }
  const number = (published.data as { number?: unknown } | null)?.number;
  refresh(input.slug);
  revalidatePath("/models");
  return typeof number === "number" ? { ok: true, number } : { ok: false, message: GENERIC };
}

/** Deletes the open draft. With none, there is nothing to do. */
export async function discardDraft(slug: unknown): Promise<DraftResult> {
  if (typeof slug !== "string" || !isModelSlug(slug)) return { ok: false, message: UNREADABLE };
  await requireUser(`/models/${slug}/edit`);
  const strategy = await strategyIdOf(slug);
  if (!strategy) return { ok: false, message: GENERIC };
  const state = await stateOf(strategy);
  if (!state) return { ok: false, message: GENERIC };
  if (state.draft) {
    const supabase = await createClient();
    const discarded = await supabase.rpc("discard_draft", { p_version: state.draft.id });
    if (discarded.error) return refused(discarded.error);
  }
  refresh(slug);
  return { ok: true };
}
