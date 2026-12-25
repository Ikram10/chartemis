import "server-only";
import { cache } from "react";
import { loadForUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { savedLibrary, type LibraryRows, type SavedLibrary } from "./mapping";

/** PostgREST returns at most 1000 rows; a full page means the read may be cut short, so it fails loudly. */
const PAGE = 1000;
function rowsOf<T>(result: { data: T[] | null; error: { message: string } | null }, what: string): T[] {
  if (result.error || !result.data) throw new Error(`Could not read your ${what}`);
  if (result.data.length >= PAGE) throw new Error(`Too many ${what} to read at once`);
  return result.data;
}

async function readRows(fresh = false): Promise<LibraryRows> {
  const supabase = await createClient({ fresh });
  const [models, groups, rules, categories, tags, categoryScopes, tagScopes] = await Promise.all([
    supabase.from("models").select("id, name, slug, description, sort, min_r, pass_mark, template_key, archived_at, rev"),
    supabase.from("rule_groups").select("id, model_id, title, graded, sort, archived_at, rev"),
    supabase.from("rules").select("id, model_id, group_id, text, detail, kind, applies_to, mistake_tag_id, sort, archived_at, rev, auto_check"),
    supabase.from("tag_categories").select("id, label, description, kind, pick_one, required, no_model, sort, archived_at, rev"),
    supabase.from("tags").select("id, category_id, value, description, aliases, no_model, sort, archived_at, rev"),
    supabase.from("tag_category_models").select("category_id, model_id"),
    supabase.from("tag_models").select("tag_id, model_id"),
  ]);
  return {
    models: rowsOf(models, "models"),
    groups: rowsOf(groups, "rule groups"),
    rules: rowsOf(rules, "rules"),
    categories: rowsOf(categories, "tag categories"),
    tags: rowsOf(tags, "tags"),
    categoryScopes: rowsOf(categoryScopes, "tag scopes").map((r) => ({ owner: r.category_id, model_id: r.model_id })),
    tagScopes: rowsOf(tagScopes, "tag scopes").map((r) => ({ owner: r.tag_id, model_id: r.model_id })),
  };
}

/**
 * The signed-in user's models and tag library. On first use it adds the empty Mistakes and Setups
 * categories (Q14: an idempotent step, run only after the sign-in check, never a trigger). Models
 * themselves are never seeded: the user picks a template, a setup or a blank model.
 */
export const loadLibrary = cache(async (pathname: string): Promise<SavedLibrary> => {
  const { data } = await loadForUser(pathname, readRows);
  if (data.categories.some((c) => c.kind === "mistakes") && data.categories.some((c) => c.kind === "setups")) return savedLibrary(data);
  const supabase = await createClient();
  const ensured = await supabase.rpc("ensure_user_defaults");
  if (ensured.error) throw new Error("Could not set up your tag library");
  return savedLibrary(await readRows(true));
});

/**
 * The library as saved, with no first-use step: for screens that only show figures (the Dashboard's
 * rule cost card), so drawing them never writes. With no models the caller shows nothing.
 */
export const readLibrary = cache(async (pathname: string): Promise<SavedLibrary> => savedLibrary((await loadForUser(pathname, readRows)).data));
