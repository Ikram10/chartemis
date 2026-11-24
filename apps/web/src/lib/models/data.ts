import "server-only";
import { seedPayload, versionLabel, type ModelId, type StrategyContent, type TaxonomyContent } from "@chartemis/core";
import { cache } from "react";
import { loadForUser } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { savedModels, strategyContent, ukDate, type ModelRows, type SavedModel, type SavedModels, type SavedVersion } from "./mapping";
import type { ModelSlug } from "./slugs";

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
      ? supabase.from("tags").select("category_id, taxonomy_version_id, value, description, aliases, setup_model, pick_group, pick_required, models, sort, lineage_id").eq("taxonomy_version_id", taxonomyId)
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

/** The criteria, fails and checklist of the given versions, each read under row-level security. */
async function readContents(model: ModelId, versionIds: readonly string[]): Promise<Map<string, StrategyContent>> {
  const supabase = await createClient();
  const ids = [...versionIds];
  const [criteria, fails, groups, rules] = await Promise.all([
    supabase.from("rubric_criteria").select("version_id, star, criterion").in("version_id", ids),
    supabase.from("auto_fail_rules").select("version_id, key, label, mistake_tag, sort").in("version_id", ids),
    supabase.from("rule_groups").select("id, version_id, title, sort").in("version_id", ids),
    supabase.from("rules").select("group_id, version_id, title, outcome_scope, sort").in("version_id", ids),
  ]);
  if (criteria.error || fails.error || groups.error || rules.error) fail();
  const rows = { criteria: criteria.data!, fails: fails.data!, groups: groups.data!, rules: rules.data! };
  return new Map(ids.map((id) => [id, strategyContent(model, id, rows)]));
}

/** The model's open draft (id and the UK date it was started), or null. */
async function readDraft(strategyId: string): Promise<{ id: string; started: string } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("strategy_versions").select("id, created_at").eq("strategy_id", strategyId).eq("status", "draft").maybeSingle();
  if (error) fail();
  return data ? { id: data.id, started: ukDate(data.created_at) } : null;
}

export interface EditorData {
  readonly saved: SavedModel;
  readonly taxonomy: TaxonomyContent;
  /** The published version a draft starts from (the current one). */
  readonly base: { readonly number: number; readonly label: string; readonly content: StrategyContent };
  /** The saved draft, or a copy of the current version when there is none yet (nothing is written on a visit). */
  readonly draft: StrategyContent;
  readonly draftStarted: string | null;
}

/**
 * What the editor needs for one model. A visit writes nothing: with no draft yet, the editor opens on
 * a copy of the current version, and the first Save starts the draft. A draft is always based on the
 * current version, since publishing is the only way a newer one appears and it consumes the draft.
 */
export const loadEditorFor = cache(async (slug: ModelSlug): Promise<EditorData> => {
  const data = await loadModelsFor(`/models/${slug}/edit`);
  const saved = data.models.find((m) => m.slug === slug);
  if (!saved) throw new Error("Model not found for this account");
  const draft = await readDraft(saved.id);
  const content = draft ? (await readContents(saved.model, [draft.id])).get(draft.id)! : saved.content;
  return {
    saved,
    taxonomy: data.taxonomy,
    base: { number: saved.current.number, label: versionLabel(saved.current), content: saved.content },
    draft: content,
    draftStarted: draft?.started ?? null,
  };
});

/** Whether the model has an open draft, and when it was started, for "Continue draft". */
export const loadDraftMarker = cache(async (slug: ModelSlug): Promise<{ started: string } | null> => {
  const data = await loadModelsFor(`/models/${slug}`);
  const saved = data.models.find((m) => m.slug === slug);
  if (!saved) return null;
  const draft = await readDraft(saved.id);
  return draft ? { started: draft.started } : null;
});

export interface VersionData {
  readonly saved: SavedModel;
  readonly version: SavedVersion;
  readonly content: StrategyContent;
  /** The version it was edited from, and what that held; null for the seeded version 1. */
  readonly parent: { readonly version: SavedVersion; readonly content: StrategyContent } | null;
}

/** One published version and the one it came from, read only when the page is opened. Null when there is no such version. */
export const loadVersionFor = cache(async (slug: ModelSlug, number: number): Promise<VersionData | null> => {
  const data = await loadModelsFor(`/models/${slug}/version/${number}`);
  const saved = data.models.find((m) => m.slug === slug);
  const version = saved?.versions.find((v) => v.number === number);
  if (!saved || !version) return null;
  const parentVersion = version.basedOn ? saved.versions.find((v) => v.number === version.basedOn!.number) : undefined;
  const contents = await readContents(saved.model, parentVersion ? [version.id, parentVersion.id] : [version.id]);
  return {
    saved,
    version,
    content: contents.get(version.id)!,
    parent: parentVersion ? { version: parentVersion, content: contents.get(parentVersion.id)! } : null,
  };
});
