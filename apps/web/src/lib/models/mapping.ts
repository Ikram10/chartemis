/**
 * Database rows of migration 0012 to core content and to the views the Models pages show (Phase 3B).
 * Pure: no I/O. The loaders in `data.ts` fetch the rows; the lab builds the same rows from
 * `seedPayload()`, so the lab screen and a freshly seeded account are the same picture.
 */

import {
  AUTOMATIC_FAILS,
  MODEL_IDS,
  OUTCOME_SCOPES,
  RULES,
  RUBRIC_STARS,
  rubricVersionOf,
  seedPayload,
  tagsForModel,
  TZ_UK,
  versionLabel,
  wallTime,
  type AutomaticFailId,
  type ModelId,
  type OutcomeScope,
  type StarNumber,
  type StrategyContent,
  type Tag,
  type TagCategory,
  type TagScope,
  type TaxonomyContent,
} from "@chartemis/core";
import type { ModelDetailView } from "@/components/models/model-view";
import type { Database } from "@/lib/supabase/database.types";
import { slugOfModelId, type ModelSlug } from "./slugs";

type Row<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];

export type StrategyRow = Pick<Row<"strategies">, "id" | "model" | "name" | "sort">;
export type VersionRow = Pick<Row<"strategy_versions">, "id" | "strategy_id" | "number" | "published_at" | "change_note" | "source" | "based_on_id">;
export type CriterionRow = Pick<Row<"rubric_criteria">, "version_id" | "star" | "criterion">;
export type FailRow = Pick<Row<"auto_fail_rules">, "version_id" | "key" | "label" | "mistake_tag" | "sort">;
export type GroupRow = Pick<Row<"rule_groups">, "id" | "version_id" | "title" | "sort">;
export type RuleRow = Pick<Row<"rules">, "group_id" | "version_id" | "title" | "outcome_scope" | "sort">;
export type TaxonomyVersionRow = Pick<Row<"taxonomy_versions">, "id" | "number" | "published_at">;
export type CategoryRow = Pick<Row<"tag_categories">, "id" | "taxonomy_version_id" | "key" | "label" | "description" | "src" | "models" | "sort">;
export type TagRow = Pick<Row<"tags">, "category_id" | "taxonomy_version_id" | "value" | "description" | "aliases" | "setup_model" | "pick_group" | "pick_required" | "models" | "sort" | "lineage_id">;

/** Every row the Models pages read, for one user (RLS scopes each table). */
export interface ModelRows {
  readonly strategies: readonly StrategyRow[];
  /** Published versions only. */
  readonly versions: readonly VersionRow[];
  readonly criteria: readonly CriterionRow[];
  readonly fails: readonly FailRow[];
  readonly groups: readonly GroupRow[];
  readonly rules: readonly RuleRow[];
  /** Published taxonomy versions only. */
  readonly taxonomyVersions: readonly TaxonomyVersionRow[];
  readonly categories: readonly CategoryRow[];
  readonly tags: readonly TagRow[];
}

export interface SavedVersion {
  readonly id: string;
  readonly number: number;
  /** The UK date it was published (YYYY-MM-DD). */
  readonly published: string;
  readonly changeNote: string;
  readonly source: string;
  /** The published version its draft was copied from; absent for the seeded version 1. */
  readonly basedOn?: { readonly number: number; readonly source: string };
}

export interface SavedModel {
  readonly id: string;
  readonly slug: ModelSlug;
  readonly model: ModelId;
  readonly name: string;
  /** The latest published version and what it holds. */
  readonly current: SavedVersion;
  readonly content: StrategyContent;
  /** Every published version, newest first. */
  readonly versions: readonly SavedVersion[];
}

export interface SavedModels {
  readonly models: readonly SavedModel[];
  readonly taxonomy: TaxonomyContent;
  /** The latest published taxonomy version's number and UK publish date. */
  readonly taxonomyVersion: { readonly number: number; readonly published: string };
}

const FAIL_KEYS: readonly AutomaticFailId[] = AUTOMATIC_FAILS.map((f) => f.id);
const SCOPES: readonly TagScope[] = [...MODEL_IDS, "discretion"];

function oneOf<T extends string>(value: string, allowed: readonly T[], what: string): T {
  if (!(allowed as readonly string[]).includes(value)) throw new Error(`Unexpected ${what}: ${value}`);
  return value as T;
}
const scopes = (list: readonly string[] | null): readonly TagScope[] | undefined => (list ? list.map((m) => oneOf(m, SCOPES, "model scope")) : undefined);
const bySort = <T extends { sort: number }>(a: T, b: T) => a.sort - b.sort;

/** The UK calendar date of a timestamp, e.g. "2026-11-24". */
export function ukDate(iso: string): string {
  const w = wallTime(new Date(iso), TZ_UK);
  return `${w.year}-${String(w.month).padStart(2, "0")}-${String(w.day).padStart(2, "0")}`;
}

/** One model version's rows as core content. Throws when a star is missing, since a published version has all five. */
export function strategyContent(model: ModelId, versionId: string, rows: Pick<ModelRows, "criteria" | "fails" | "groups" | "rules">): StrategyContent {
  const criteria = Object.fromEntries(
    RUBRIC_STARS.map(({ star }) => {
      const row = rows.criteria.find((c) => c.version_id === versionId && c.star === star);
      if (!row) throw new Error(`Version ${versionId} has no star ${star}`);
      return [star, row.criterion];
    }),
  ) as Record<StarNumber, string>;
  const automaticFails = rows.fails
    .filter((f) => f.version_id === versionId)
    .sort(bySort)
    .map((f) => ({ key: oneOf(f.key, FAIL_KEYS, "automatic fail"), label: f.label, mistakeTag: f.mistake_tag }));
  const checklist = rows.groups
    .filter((g) => g.version_id === versionId)
    .sort(bySort)
    .map((g) => ({
      title: g.title,
      rules: rows.rules
        .filter((r) => r.group_id === g.id)
        .sort(bySort)
        .map((r) => ({ title: r.title, scope: oneOf<OutcomeScope>(r.outcome_scope, OUTCOME_SCOPES, "outcome scope") })),
    }));
  return { model, criteria, automaticFails, checklist };
}

/** One taxonomy version's rows as core content. */
export function taxonomyContent(versionId: string, rows: Pick<ModelRows, "categories" | "tags">): TaxonomyContent {
  const categories: TagCategory[] = rows.categories
    .filter((c) => c.taxonomy_version_id === versionId)
    .sort(bySort)
    .map((c) => {
      const models = scopes(c.models);
      const tags: Tag[] = rows.tags
        .filter((t) => t.category_id === c.id)
        .sort(bySort)
        .map((t) => {
          const tagModels = scopes(t.models);
          return {
            value: t.value,
            ...(t.description ? { description: t.description } : {}),
            ...(t.aliases.length ? { aliases: t.aliases } : {}),
            ...(t.setup_model ? { model: oneOf(t.setup_model, SCOPES, "setup model") } : {}),
            ...(t.pick_group !== null && t.pick_required !== null ? { pick: { group: t.pick_group, required: t.pick_required } } : {}),
            ...(tagModels ? { models: tagModels } : {}),
            lineage: t.lineage_id,
          };
        });
      return {
        id: c.key,
        label: c.label,
        src: c.src,
        ...(c.description ? { description: c.description } : {}),
        ...(models ? { models } : {}),
        tags,
      };
    });
  return { categories };
}

function savedVersion(v: VersionRow, published: readonly VersionRow[]): SavedVersion {
  // Only published versions are read, and publishing sets both.
  if (v.number === null || v.published_at === null) throw new Error(`Version ${v.id} is not published`);
  // A draft is only ever copied from a published version, so its parent is among the rows read.
  const parent = v.based_on_id ? published.find((p) => p.id === v.based_on_id) : undefined;
  return {
    id: v.id,
    number: v.number,
    published: ukDate(v.published_at),
    changeNote: v.change_note,
    source: v.source,
    ...(parent?.number ? { basedOn: { number: parent.number, source: parent.source } } : {}),
  };
}

/** All of a user's models and the latest taxonomy, in display order. Null when nothing is seeded yet. */
export function savedModels(rows: ModelRows): SavedModels | null {
  const latestTaxonomy = [...rows.taxonomyVersions].sort((a, b) => (b.number ?? 0) - (a.number ?? 0))[0];
  if (!rows.strategies.length || !latestTaxonomy) return null;
  const models = [...rows.strategies].sort(bySort).map((s): SavedModel => {
    const model = oneOf(s.model, MODEL_IDS, "model");
    const versions = rows.versions
      .filter((v) => v.strategy_id === s.id)
      .sort((a, b) => (b.number ?? 0) - (a.number ?? 0))
      .map((v) => savedVersion(v, rows.versions));
    const current = versions[0];
    if (!current) throw new Error(`Model ${s.id} has no published version`);
    return { id: s.id, slug: slugOfModelId(model), model, name: s.name, current, content: strategyContent(model, current.id, rows), versions };
  });
  return {
    models,
    taxonomy: taxonomyContent(latestTaxonomy.id, rows),
    taxonomyVersion: { number: latestTaxonomy.number ?? 0, published: latestTaxonomy.published_at ? ukDate(latestTaxonomy.published_at) : "" },
  };
}

/** A doc reference in plain words: "audit_rubric.md v3.5 §1" reads "audit rubric v3.5 §1". */
const plainSource = (source: string) => source.replace(".md", "").replace(/_/g, " ");
const dateWords = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** A saved model's detail page before any trade: the real content, every figure "—" (Phase 3B). */
export function appModelView(
  saved: SavedModel,
  taxonomy: TaxonomyContent,
  basePath = "/models",
  taxonomyVersion?: SavedModels["taxonomyVersion"],
  draft: { readonly started: string } | null = null,
): ModelDetailView {
  const tags = tagsForModel(taxonomy, saved.model);
  return {
    slug: saved.slug,
    model: saved.model,
    name: saved.name,
    // Only the seeded version 1 names a rubric version; an edit says what it came from (Q104).
    versionLabel: versionLabel(saved.current),
    stats: null,
    facts: {
      minR: { value: RULES.minR.value[saved.model], src: RULES.minR.src },
      maxRiskPct: { value: RULES.risk.maxRiskPct.value, src: RULES.risk.maxRiskPct.src },
      setups: tags.find((c) => c.id === "setups")?.tags ?? [],
    },
    stars: RUBRIC_STARS.map(({ star, numeral, name }) => ({ star, numeral, name, criterion: saved.content.criteria[star], follow: null })),
    fails: saved.content.automaticFails.map((f) => ({ key: f.key, label: f.label, follow: null })),
    taxonomy: tags.map((c) => ({ id: c.id, label: c.label, tags: c.tags })),
    ...(taxonomyVersion ? { taxonomyLabel: `Taxonomy version ${taxonomyVersion.number} · published ${dateWords(taxonomyVersion.published)}` } : {}),
    versions: {
      headers: ["Rubric", "Change note"],
      rows: saved.versions.map((v) => ({
        id: v.id,
        number: v.number,
        current: v.id === saved.current.id,
        published: v.published,
        // Only the seeded version 1 is the doc's rubric as written; an edit names none.
        cells: [(!v.basedOn && v.number === 1 && rubricVersionOf(v.source)) || "—", v.changeNote || (!v.basedOn && v.number === 1 && v.source ? `Seeded from ${plainSource(v.source)}` : "—")],
        reviews: 0,
        href: `${basePath}/${saved.slug}/version/${v.number}`,
      })),
    },
    trades: null,
    draft,
    basePath,
    app: true,
  };
}

/**
 * The rows `seed_strategies(seedPayload())` writes, built in memory with stable ids and one publish
 * time. Lets the lab show exactly what a new account sees, and lets a test prove that the mapping
 * gives back the core constants.
 */
export function seedRows(publishedAt: string): ModelRows {
  const payload = seedPayload();
  const tv = "seed-taxonomy-1";
  const categories: CategoryRow[] = payload.taxonomy.categories.map((c) => ({
    id: `seed-category-${c.key}`,
    taxonomy_version_id: tv,
    key: c.key,
    label: c.label,
    description: c.description,
    src: c.src,
    models: c.models ? [...c.models] : null,
    sort: c.sort,
  }));
  const tags: TagRow[] = payload.taxonomy.categories.flatMap((c) =>
    c.tags.map((t) => ({
      category_id: `seed-category-${c.key}`,
      taxonomy_version_id: tv,
      value: t.value,
      description: t.description,
      aliases: [...t.aliases],
      setup_model: t.setup_model,
      pick_group: t.pick_group,
      pick_required: t.pick_required,
      models: t.models ? [...t.models] : null,
      sort: t.sort,
      lineage_id: `seed-lineage-${c.key}-${t.sort}`,
    })),
  );
  const strategies: StrategyRow[] = payload.strategies.map((s) => ({ id: `seed-${s.model}`, model: s.model, name: s.name, sort: s.sort }));
  const versions: VersionRow[] = payload.strategies.map((s) => ({
    id: `seed-${s.model}-v1`,
    strategy_id: `seed-${s.model}`,
    number: 1,
    published_at: publishedAt,
    change_note: "",
    source: s.source,
    based_on_id: null,
  }));
  const criteria: CriterionRow[] = payload.strategies.flatMap((s) => s.criteria.map((c) => ({ version_id: `seed-${s.model}-v1`, star: c.star, criterion: c.criterion })));
  const fails: FailRow[] = payload.strategies.flatMap((s) => s.auto_fails.map((f) => ({ version_id: `seed-${s.model}-v1`, key: f.key, label: f.label, mistake_tag: f.mistake_tag, sort: f.sort })));
  const groups: GroupRow[] = payload.strategies.flatMap((s) => s.rule_groups.map((g) => ({ id: `seed-${s.model}-${g.title}`, version_id: `seed-${s.model}-v1`, title: g.title, sort: g.sort })));
  const rules: RuleRow[] = payload.strategies.flatMap((s) =>
    s.rule_groups.flatMap((g) => g.rules.map((r) => ({ group_id: `seed-${s.model}-${g.title}`, version_id: `seed-${s.model}-v1`, title: r.title, outcome_scope: r.outcome_scope, sort: r.sort }))),
  );
  return { strategies, versions, criteria, fails, groups, rules, taxonomyVersions: [{ id: tv, number: 1, published_at: publishedAt }], categories, tags };
}
