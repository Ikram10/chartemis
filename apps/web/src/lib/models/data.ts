import "server-only";
import { seedPayload } from "@chartemis/core";
import { cache } from "react";
import { loadForUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { savedModels, type ModelRows, type SavedModels } from "./mapping";

const fail = (): never => {
  throw new Error("Could not load models");
};

/**
 * Every row the Models pages need, in two round trips, each read scoped to the user by row-level
 * security:
 *   1. the models, their published versions and the published taxonomy versions;
 *   2. only the current version's criteria, fails and checklist, and only the latest taxonomy's
 *      categories and tags.
 * Reading only the current versions keeps every read far under PostgREST's row limit however many
 * versions are published later.
 */
async function readRows(): Promise<ModelRows> {
  const supabase = await createClient();
  const [strategies, versions, taxonomyVersions] = await Promise.all([
    supabase.from("strategies").select("id, model, name, sort"),
    supabase.from("strategy_versions").select("id, strategy_id, number, published_at, change_note, source, based_on_id").eq("status", "published"),
    supabase.from("taxonomy_versions").select("id, number, published_at").eq("status", "published").order("number", { ascending: false }).limit(1),
  ]);
  if (strategies.error || versions.error || taxonomyVersions.error) fail();

  const current = new Map<string, { id: string; number: number }>();
  for (const v of versions.data!) {
    const best = current.get(v.strategy_id);
    if (!best || (v.number ?? 0) > best.number) current.set(v.strategy_id, { id: v.id, number: v.number ?? 0 });
  }
  const versionIds = [...current.values()].map((v) => v.id);
  const taxonomyId = taxonomyVersions.data![0]?.id ?? null;

  const none = { data: [], error: null } as const;
  const [criteria, fails, groups, rules, categories, tags] = await Promise.all([
    versionIds.length ? supabase.from("rubric_criteria").select("version_id, star, criterion").in("version_id", versionIds) : none,
    versionIds.length ? supabase.from("auto_fail_rules").select("version_id, key, label, mistake_tag, sort").in("version_id", versionIds) : none,
    versionIds.length ? supabase.from("rule_groups").select("id, version_id, title, sort").in("version_id", versionIds) : none,
    versionIds.length ? supabase.from("rules").select("group_id, version_id, title, outcome_scope, sort").in("version_id", versionIds) : none,
    taxonomyId ? supabase.from("tag_categories").select("id, taxonomy_version_id, key, label, description, src, models, sort").eq("taxonomy_version_id", taxonomyId) : none,
    taxonomyId
      ? supabase.from("tags").select("category_id, taxonomy_version_id, value, description, aliases, setup_model, pick_group, pick_required, models, sort").eq("taxonomy_version_id", taxonomyId)
      : none,
  ]);
  if (criteria.error || fails.error || groups.error || rules.error || categories.error || tags.error) fail();

  return {
    strategies: strategies.data!,
    versions: versions.data!,
    criteria: criteria.data!,
    fails: fails.data!,
    groups: groups.data!,
    rules: rules.data!,
    taxonomyVersions: taxonomyVersions.data!,
    categories: categories.data!,
    tags: tags.data!,
  };
}

/** The saved models, or null when nothing (or only part of a first seed, still committing) can be read yet. */
async function readModels(): Promise<SavedModels | null> {
  const rows = await readRows();
  // A model with no published version means another request's seed is committing right now.
  if (rows.strategies.some((s) => !rows.versions.some((v) => v.strategy_id === s.id))) return null;
  return savedModels(rows);
}

/**
 * The user's three models and the latest taxonomy, for one page (cached per request, so its parts
 * share one load). The reads start alongside the sign-in check, but the first-visit seed (a write)
 * runs only after the user has passed it, allowlist included. The seed is `seed_strategies(seedPayload())`
 * (Q14 pattern, Phase 3 choice 3): idempotent and locked per user, so two first loads at once seed once.
 */
export const loadModelsFor = cache(async (pathname: string): Promise<SavedModels> => {
  const { data: first } = await loadForUser(pathname, readModels);
  if (first) return first;

  const supabase = await createClient();
  const seeded = await supabase.rpc("seed_strategies", { p_payload: seedPayload() as unknown as Json });
  if (seeded.error) throw new Error("Could not set up models");
  return (await readModels()) ?? fail();
});
