import "server-only";
import { taxonomyVersionLabel, type TagInUse, type TaxonomyContent } from "@chartemis/core";
import { cache } from "react";
import { loadModelsFor } from "@/lib/models/data";
import { taxonomyContent, ukDate } from "@/lib/models/mapping";
import { createClient } from "@/lib/supabase/server";

const fail = (): never => {
  throw new Error("Could not load tags");
};

export interface TaxonomyVersionInfo {
  readonly id: string;
  readonly number: number;
  /** UK date (YYYY-MM-DD). */
  readonly published: string;
  readonly changeNote: string;
  readonly source: string;
  readonly basedOn: number | null;
  /** e.g. "Version 2 · edited from version 1". */
  readonly label: string;
}

export interface TaxonomyData {
  /** Every published version, newest first. */
  readonly versions: readonly TaxonomyVersionInfo[];
  /** The latest published version: what every model and discretion trade uses. */
  readonly current: TaxonomyVersionInfo;
  readonly content: TaxonomyContent;
  /** The Mistakes tags the models' current automatic fails add (Q18), for Q55 in reverse. */
  readonly inUse: readonly TagInUse[];
  /** The open draft, if any: its id, the version it came from and the UK date it was started. */
  readonly draft: { readonly id: string; readonly basedOn: number | null; readonly started: string } | null;
}

/** The categories and tags of the given versions, read under row-level security. */
async function readTaxonomies(versionIds: readonly string[]): Promise<Map<string, TaxonomyContent>> {
  const supabase = await createClient();
  const ids = [...versionIds];
  const [categories, tags] = await Promise.all([
    supabase.from("tag_categories").select("id, taxonomy_version_id, key, label, description, src, models, sort").in("taxonomy_version_id", ids),
    supabase.from("tags").select("category_id, taxonomy_version_id, value, description, aliases, setup_model, pick_group, pick_required, models, sort, lineage_id").in("taxonomy_version_id", ids),
  ]);
  if (categories.error || tags.error) fail();
  const rows = { categories: categories.data!, tags: tags.data! };
  return new Map(ids.map((id) => [id, taxonomyContent(id, rows)]));
}

/**
 * The taxonomy for Settings → Tags (Phase 3C-ii), cached per request. The models load first, so a
 * first visit seeds them and the taxonomy (sign-in and allowlist checked there), and their current
 * fails give the tags in use. Then the versions and the open draft, scoped by row-level security.
 */
export const loadTaxonomyFor = cache(async (pathname: string): Promise<TaxonomyData> => {
  const models = await loadModelsFor(pathname);
  const supabase = await createClient();
  const { data, error } = await supabase.from("taxonomy_versions").select("id, status, number, published_at, change_note, source, based_on_id, created_at");
  if (error || !data) return fail();

  const published = data.filter((v) => v.status === "published" && v.number !== null && v.published_at !== null).sort((a, b) => b.number! - a.number!);
  const numberOf = (id: string | null) => (id ? (published.find((p) => p.id === id)?.number ?? null) : null);
  const versions = published.map((v): TaxonomyVersionInfo => {
    const basedOn = numberOf(v.based_on_id);
    const parentSource = published.find((p) => p.id === v.based_on_id)?.source ?? "";
    return {
      id: v.id,
      number: v.number!,
      published: ukDate(v.published_at!),
      changeNote: v.change_note,
      source: v.source,
      basedOn,
      label: taxonomyVersionLabel({ number: v.number!, source: v.source, ...(basedOn ? { basedOn: { number: basedOn, source: parentSource } } : {}) }),
    };
  });
  const current = versions[0] ?? fail();
  const d = data.find((v) => v.status === "draft");
  return {
    versions,
    current,
    content: models.taxonomy,
    inUse: models.models.flatMap((m) => m.content.automaticFails.map((f) => ({ tag: f.mistakeTag, model: m.model }))),
    draft: d ? { id: d.id, basedOn: numberOf(d.based_on_id), started: ukDate(d.created_at) } : null,
  };
});

/** What the editor opens on: the saved draft, or a copy of the current version (a visit writes nothing). */
export const loadTaxonomyEditor = cache(async (): Promise<TaxonomyData & { readonly draftContent: TaxonomyContent }> => {
  const data = await loadTaxonomyFor("/settings/tags/edit");
  const draftContent = data.draft ? (await readTaxonomies([data.draft.id])).get(data.draft.id)! : data.content;
  return { ...data, draftContent };
});

/** One published version and the one it came from. Null when there is no such version. */
export const loadTaxonomyVersion = cache(async (number: number) => {
  const data = await loadTaxonomyFor(`/settings/tags/versions/${number}`);
  const version = data.versions.find((v) => v.number === number);
  if (!version) return null;
  const parent = version.basedOn ? data.versions.find((v) => v.number === version.basedOn) : undefined;
  const contents = await readTaxonomies(parent ? [version.id, parent.id] : [version.id]);
  return { data, version, content: contents.get(version.id)!, parent: parent ? { version: parent, content: contents.get(parent.id)! } : null };
});
