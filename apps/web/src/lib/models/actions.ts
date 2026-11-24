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

/**
 * The refusals 0012 and 0013 raise in plain words (errcode 23514 with our own message). Anything else
 * (a table check's internal name, a lost connection) becomes the generic message; its detail never
 * reaches the browser.
 */
const OWN_MESSAGES = [
  "A criterion must be one line",
  "A version needs five criteria",
  "A change note is required",
  "Already published",
  "Dual sweep is not an automatic fail on Traditional SMC",
  "A published version cannot change",
];
function refused(error: { code?: string; message?: string }): { ok: false; message: string } {
  const m = error.message ?? "";
  if (error.code === "23514" && (OWN_MESSAGES.some((o) => m.startsWith(o)) || /^The Mistakes tag "[^"]+" is /.test(m) || /adds only its own Mistakes tag/.test(m))) {
    return { ok: false, message: m.endsWith(".") ? m : `${m}.` };
  }
  if (error.code === "23505") return { ok: false, message: "Two groups, or two rules in one group, share a title." };
  if (error.code === "P0002") return { ok: false, message: "That draft no longer exists. Reload the page." };
  return { ok: false, message: GENERIC };
}

const refresh = (slug: ModelSlug) => revalidatePath(`/models/${slug}`, "layout");

/** The user's model row (row-level security scopes it), checked against the slug. */
async function strategyIdOf(slug: ModelSlug): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("strategies").select("id").eq("model", modelOfSlug(slug)).maybeSingle();
  return error || !data ? null : data.id;
}

/** Starts the draft if there is none (a copy of the current version), then writes the content in one call. */
async function writeDraft(slug: ModelSlug, content: StrategyContent): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const strategy = await strategyIdOf(slug);
  if (!strategy) return { ok: false, message: GENERIC };
  const supabase = await createClient();
  const started = await supabase.rpc("start_draft", { p_strategy: strategy });
  if (started.error) return refused(started.error);
  const saved = await supabase.rpc("save_draft", { p_version: started.data, p_content: content as unknown as Json });
  if (saved.error) return refused(saved.error);
  return { ok: true, id: started.data };
}

/** Every action is its own entry point: check the session, then rebuild the input. */
async function entry(slug: unknown, content: unknown): Promise<{ slug: ModelSlug; content: StrategyContent } | null> {
  if (typeof slug !== "string" || !isModelSlug(slug)) return null;
  await requireUser(`/models/${slug}/edit`);
  const parsed = parseStrategyContent(content, modelOfSlug(slug));
  return parsed ? { slug, content: parsed } : null;
}

export async function saveDraft(slug: unknown, content: unknown): Promise<DraftResult> {
  const input = await entry(slug, content);
  if (!input) return { ok: false, message: UNREADABLE };
  const written = await writeDraft(input.slug, input.content);
  if (!written.ok) return written;
  refresh(input.slug);
  return { ok: true };
}

/**
 * Saves the draft, checks it against the current version and the latest taxonomy (no empty diff,
 * none of the core problems), then publishes it. 0013's publish_draft checks the same rules again
 * and locks the version.
 */
export async function publishDraft(slug: unknown, content: unknown, note: unknown): Promise<PublishActionResult> {
  const input = await entry(slug, content);
  if (!input) return { ok: false, message: UNREADABLE };
  const changeNote = parseNote(note);
  if (!changeNote) return { ok: false, message: "Add a change note of up to 1,000 characters." };

  const { models, taxonomy } = await loadModelsFor(`/models/${input.slug}/edit`);
  const current = models.find((m) => m.slug === input.slug);
  if (!current) return { ok: false, message: GENERIC };
  if (isUnchanged(current.content, input.content)) return { ok: false, message: "Nothing has changed since the published version." };
  const problems = strategyProblems(input.content, taxonomy);
  if (problems.length) return { ok: false, message: `Fix the draft first: ${problems[0]}.` };

  const written = await writeDraft(input.slug, input.content);
  if (!written.ok) return written;
  const supabase = await createClient();
  const published = await supabase.rpc("publish_draft", { p_version: written.id, p_note: changeNote });
  if (published.error) return refused(published.error);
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
  const supabase = await createClient();
  const { data, error } = await supabase.from("strategy_versions").select("id").eq("strategy_id", strategy).eq("status", "draft").maybeSingle();
  if (error) return { ok: false, message: GENERIC };
  if (data) {
    const discarded = await supabase.rpc("discard_draft", { p_version: data.id });
    if (discarded.error) return refused(discarded.error);
  }
  refresh(slug);
  return { ok: true };
}
