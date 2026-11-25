/**
 * A taxonomy draft as it arrives from the browser, rebuilt into core `TaxonomyContent` (Phase 3C-ii).
 * Every server action parses its input here first: nothing the browser sends is passed on as is.
 * Shape only; the rules (`taxonomyProblems`, and 0014's `save_taxonomy_draft` / publish) come after.
 */

import { CATEGORY_KEY, MODEL_IDS, TAXONOMY_LIMITS, type Tag, type TagCategory, type TagScope, type TaxonomyContent } from "@chartemis/core";

/** 0014's limits: at most 40 categories and 200 tags in each, 10 older names a tag. */
export const COUNTS = { categories: 40, tags: 200, aliases: 10 } as const;

const SCOPES: readonly TagScope[] = [...MODEL_IDS, "discretion"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string | null => (typeof v === "string" && v.length <= max ? v : null);
const optText = (v: unknown, max: number): string | null | undefined => (v === undefined ? undefined : text(v, max));
const only = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).every((k) => keys.includes(k));

/** A list of scopes, absent (every model), or null when it isn't one. */
function scopes(v: unknown): readonly TagScope[] | undefined | null {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length > SCOPES.length || !v.every((x) => typeof x === "string" && (SCOPES as readonly string[]).includes(x))) return null;
  return v as TagScope[];
}

function parseTag(t: unknown): Tag | null {
  if (!isRecord(t) || !only(t, ["value", "description", "aliases", "model", "pick", "models", "lineage"])) return null;
  const value = text(t.value, TAXONOMY_LIMITS.value + 20);
  const description = optText(t.description, TAXONOMY_LIMITS.description);
  if (value === null || description === null) return null;
  let aliases: string[] | undefined;
  if (t.aliases !== undefined) {
    if (!Array.isArray(t.aliases) || t.aliases.length > COUNTS.aliases || !t.aliases.every((a) => text(a, TAXONOMY_LIMITS.value) !== null)) return null;
    aliases = (t.aliases as string[]).map((a) => a.trim());
  }
  if (t.model !== undefined && (typeof t.model !== "string" || !(SCOPES as readonly string[]).includes(t.model))) return null;
  let pick: Tag["pick"];
  if (t.pick !== undefined) {
    if (!isRecord(t.pick) || !only(t.pick, ["group", "required"]) || typeof t.pick.required !== "boolean") return null;
    const group = text(t.pick.group, 60);
    if (!group) return null;
    pick = { group, required: t.pick.required };
  }
  const models = scopes(t.models);
  if (models === null) return null;
  if (t.lineage !== undefined && (typeof t.lineage !== "string" || !UUID.test(t.lineage))) return null;
  return {
    value: value.trim(),
    ...(description?.trim() ? { description: description.trim() } : {}),
    ...(aliases?.length ? { aliases } : {}),
    ...(t.model !== undefined ? { model: t.model as TagScope } : {}),
    ...(pick ? { pick } : {}),
    ...(models ? { models } : {}),
    ...(t.lineage !== undefined ? { lineage: t.lineage as string } : {}),
  };
}

function parseCategory(c: unknown): TagCategory | null {
  if (!isRecord(c) || !only(c, ["id", "label", "src", "description", "models", "tags"])) return null;
  if (typeof c.id !== "string" || !CATEGORY_KEY.test(c.id)) return null;
  const label = text(c.label, TAXONOMY_LIMITS.label + 20);
  const src = optText(c.src, 200);
  const description = optText(c.description, TAXONOMY_LIMITS.description);
  const models = scopes(c.models);
  if (label === null || src === null || description === null || models === null) return null;
  if (!Array.isArray(c.tags) || c.tags.length > COUNTS.tags) return null;
  const tags: Tag[] = [];
  for (const t of c.tags) {
    const tag = parseTag(t);
    if (!tag) return null;
    tags.push(tag);
  }
  return {
    id: c.id,
    label: label.trim(),
    src: src ?? "",
    ...(description?.trim() ? { description: description.trim() } : {}),
    ...(models ? { models } : {}),
    tags,
  };
}

/** The draft, or null when anything is missing, extra-long or of the wrong kind. */
export function parseTaxonomyContent(input: unknown): TaxonomyContent | null {
  if (!isRecord(input) || !only(input, ["categories"]) || !Array.isArray(input.categories) || input.categories.length > COUNTS.categories) return null;
  const categories: TagCategory[] = [];
  for (const c of input.categories) {
    const category = parseCategory(c);
    if (!category) return null;
    categories.push(category);
  }
  return { categories };
}
