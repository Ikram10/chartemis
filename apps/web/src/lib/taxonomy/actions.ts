"use server";

import { isTaxonomyUnchanged, taxonomyProblems, type TaxonomyContent } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/user";
import { parseNote } from "@/lib/models/draft-input";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { loadTaxonomyFor } from "./data";
import { parseTaxonomyContent } from "./draft-input";

export type TaxonomyDraftResult = { readonly ok: true } | { readonly ok: false; readonly message: string };
export type TaxonomyPublishResult = { readonly ok: true; readonly number: number } | { readonly ok: false; readonly message: string };

const PATH = "/settings/tags/edit";
const GENERIC = "That didn't save. Check your connection and try again.";
const UNREADABLE = "That draft couldn't be read. Reload the page and try again.";
const STALE = "Your tags changed in another tab or window. Reload the page to see the latest version before editing.";

/**
 * A database refusal in plain words. 0012 and 0014's definer functions raise 23514 with messages we
 * wrote, so those pass through; a table check's own message (it names the constraint) and anything
 * else become the generic message. No other detail reaches the browser.
 */
function refused(error: { code?: string; message?: string }): { ok: false; message: string } {
  const m = (error.message ?? "").trim();
  if (error.code === "23514" && m && m.length <= 200 && !/constraint|violates|relation/i.test(m)) return { ok: false, message: m.endsWith(".") ? m : `${m}.` };
  if (error.code === "28000") return { ok: false, message: "Your session has ended. Sign in again, then try once more." };
  if (error.code === "P0002") return { ok: false, message: "That draft no longer exists. Reload the page." };
  return { ok: false, message: GENERIC };
}

/** Settings → Tags, and the Models pages that show the tags. */
function refresh() {
  revalidatePath("/settings/tags", "layout");
  revalidatePath("/models", "layout");
}

/** True when the draft was copied from the published version with this number, and it is still the latest. */
async function draftIsBasedOn(draftId: string, number: number): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("taxonomy_versions").select("id, status, number, based_on_id");
  if (error || !data) return false;
  const draft = data.find((v) => v.id === draftId);
  const latest = Math.max(0, ...data.filter((v) => v.status === "published").map((v) => v.number ?? 0));
  return !!draft && latest === number && data.find((v) => v.id === draft.based_on_id)?.number === number;
}

/** A load that failed (a dropped connection, a database error) reads as a plain message, never a stuck editor. */
async function guarded<T>(run: () => Promise<T>): Promise<T | { ok: false; message: string }> {
  try {
    return await run();
  } catch {
    return { ok: false, message: GENERIC };
  }
}

const expected = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : null);

/** Every action is its own entry point: check the session, then rebuild the input. */
async function entry(content: unknown, base: unknown): Promise<{ content: TaxonomyContent; base: number } | null> {
  await requireUser(PATH);
  const parsed = parseTaxonomyContent(content);
  const b = expected(base);
  return parsed && b ? { content: parsed, base: b } : null;
}

/**
 * Writes the draft in one call, starting it first if there is none (a copy of the current version).
 * Refuses when the editor was opened on an older version than the current one, or when the open
 * draft was copied from another version, so a stale tab can't overwrite a newer publish.
 * An unchanged save with no draft writes nothing, so no empty draft appears.
 */
async function writeDraft(content: TaxonomyContent, expectedBase: number): Promise<{ ok: true; id: string | null } | { ok: false; message: string }> {
  const data = await loadTaxonomyFor(PATH);
  if (data.current.number !== expectedBase || (data.draft && data.draft.basedOn !== expectedBase)) return { ok: false, message: STALE };
  if (!data.draft && isTaxonomyUnchanged(data.content, content)) return { ok: true, id: null };

  const supabase = await createClient();
  let id = data.draft?.id;
  if (!id) {
    const started = await supabase.rpc("start_taxonomy_draft");
    if (started.error) return refused(started.error);
    id = started.data;
    // Another tab may have published between the read above and the start: the new draft is then
    // a copy of that newer version, and this tab's content must not be saved over it.
    if (!(await draftIsBasedOn(id, expectedBase))) return { ok: false, message: STALE };
  }
  const saved = await supabase.rpc("save_taxonomy_draft", { p_version: id, p_content: content as unknown as Json });
  if (saved.error) return refused(saved.error);
  return { ok: true, id };
}

export async function saveTaxonomyDraft(content: unknown, expectedBase: unknown): Promise<TaxonomyDraftResult> {
  // The sign-in check stays outside `guarded`, so its redirect still happens.
  const input = await entry(content, expectedBase);
  if (!input) return { ok: false, message: UNREADABLE };
  return guarded(async (): Promise<TaxonomyDraftResult> => {
    const written = await writeDraft(input.content, input.base);
    if (!written.ok) return written;
    refresh();
    return { ok: true };
  });
}

/**
 * Checks the draft against the current version (no empty diff, none of the core problems: Q55 in
 * reverse, Q108–Q110), saves it, then publishes it. 0014's publish checks the rules again and locks
 * the version.
 */
export async function publishTaxonomyDraft(content: unknown, note: unknown, expectedBase: unknown): Promise<TaxonomyPublishResult> {
  const input = await entry(content, expectedBase);
  if (!input) return { ok: false, message: UNREADABLE };
  const changeNote = parseNote(note);
  if (!changeNote) return { ok: false, message: "Add a change note of up to 1,000 characters." };
  return guarded(() => publish(input, changeNote));
}

async function publish(input: { content: TaxonomyContent; base: number }, changeNote: string): Promise<TaxonomyPublishResult> {
  const data = await loadTaxonomyFor(PATH);
  if (isTaxonomyUnchanged(data.content, input.content)) return { ok: false, message: "Nothing has changed since the published version." };
  const problems = taxonomyProblems(input.content, data.inUse, data.content);
  if (problems.length) return { ok: false, message: `Fix the draft first: ${problems[0]}.` };

  const written = await writeDraft(input.content, input.base);
  if (!written.ok) return written;
  const supabase = await createClient();
  const published = await supabase.rpc("publish_taxonomy_draft", { p_version: written.id!, p_note: changeNote });
  if (published.error) {
    refresh();
    const r = refused(published.error);
    // A second publish of the same draft (another tab got there first) has nothing left to keep.
    return { ok: false, message: /already published/i.test(r.message) ? STALE : `${r.message} Your draft is saved.` };
  }
  const number = (published.data as { number?: unknown } | null)?.number;
  refresh();
  return typeof number === "number" ? { ok: true, number } : { ok: false, message: GENERIC };
}

/** Deletes the open draft, when it is the one this tab opened on. With none, there is nothing to do. */
export async function discardTaxonomyDraft(expectedBase: unknown): Promise<TaxonomyDraftResult> {
  await requireUser(PATH);
  const base = expected(expectedBase);
  if (!base) return { ok: false, message: UNREADABLE };
  return guarded(async (): Promise<TaxonomyDraftResult> => {
    const data = await loadTaxonomyFor(PATH);
    if (data.current.number !== base || (data.draft && data.draft.basedOn !== base)) return { ok: false, message: STALE };
    if (data.draft) {
      const supabase = await createClient();
      const discarded = await supabase.rpc("discard_taxonomy_draft", { p_version: data.draft.id });
      if (discarded.error) return refused(discarded.error);
    }
    refresh();
    return { ok: true };
  });
}
