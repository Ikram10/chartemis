/**
 * Ikram's tags as a tag-library template (Phase 3R), built from the current TAXONOMY
 * (audit_rubric §4 and playbook §8). Changes from the versioned taxonomy, for Ikram's approval
 * at 3R-i-b:
 * - Model, Session and Execution Window are not tag categories: the model is chosen on the
 *   trade, and session and window are derived from the entry time and the user's settings.
 * - "Pick one" is a category property, so SLQ's pick groups become their own categories:
 *   "SLQ trend" (`pro trend` / `counter trend`, one required) and "SLQ context" (`pd swept`).
 * - `discretion` gets its own category ("Discretion", any trade, with or without a model), so a
 *   discretionary trade can carry it beside its model's setup tag (audit_rubric §4 v3.6); Setups
 *   stays pick-one. The trade's discretionary flag (Q101) is separate from the tag.
 * Scopes name model template keys; creating a model from a template maps them to its id.
 */
import { TAXONOMY, type Tag, type TagCategory } from "../config/taxonomy";
import type { LibraryCategory, LibraryTag, TagCategoryKind } from "../models/tags";

export interface TemplateCategory extends LibraryCategory {
  readonly src: string;
  readonly tags: readonly LibraryTag[];
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** A template tag's id: "<category>.<value slug>", e.g. "mistakes.no-dxy-confirmation". */
export const tagId = (categoryId: string, value: string) => `${categoryId}.${slug(value)}`;

/** The old ModelId spelling, mapped to template keys. */
const KEY: Readonly<Record<string, string>> = { slq: "slq", smc: "smc", "smc 2.0": "smc-2-0" };

function fromTaxonomy(id: string): TagCategory {
  const category = TAXONOMY.find((c) => c.id === id);
  if (!category) throw new Error(`No taxonomy category ${id}`);
  return category;
}

function libraryTag(categoryId: string, tag: Tag, models: readonly string[], noModel: boolean): LibraryTag {
  return {
    id: tagId(categoryId, tag.value),
    value: tag.value,
    ...(tag.description ? { description: tag.description } : {}),
    ...(tag.aliases ? { aliases: tag.aliases } : {}),
    models,
    noModel,
    archived: false,
  };
}

function category(
  id: string,
  label: string,
  kind: TagCategoryKind,
  options: { pickOne: boolean; required: boolean; models: readonly string[]; noModel: boolean; src: string; description?: string },
  tags: readonly LibraryTag[],
): TemplateCategory {
  return { id, label, kind, ...options, archived: false, tags };
}

/** A whole taxonomy category, each tag keeping its own model scope (e.g. `dual sweep violation`). */
function copied(id: string, kind: TagCategoryKind, pickOne: boolean, required: boolean): TemplateCategory {
  const source = fromTaxonomy(id);
  const models = (source.models ?? []).filter((m) => m !== "discretion").map((m) => KEY[m]!);
  const noModel = !source.models || source.models.includes("discretion");
  return category(
    id,
    source.label,
    kind,
    { pickOne, required, models, noModel, src: source.src, ...(source.description ? { description: source.description } : {}) },
    source.tags.map((t) =>
      t.models
        ? libraryTag(id, t, t.models.filter((m) => m !== "discretion").map((m) => KEY[m]!), t.models.includes("discretion"))
        : libraryTag(id, t, [], noModel),
    ),
  );
}

const setups = fromTaxonomy("setups");
const setupTag = (categoryId: string) => (t: Tag) => libraryTag(categoryId, t, [KEY[t.model as string]!], false);

export const TAG_LIBRARY_TEMPLATE: readonly TemplateCategory[] = [
  category(
    "setups",
    "Setups",
    "setups",
    { pickOne: true, required: true, models: [], noModel: false, src: setups.src },
    setups.tags.filter((t) => !t.pick && t.model && t.model !== "discretion").map(setupTag("setups")),
  ),
  category(
    "slq-trend",
    "SLQ trend",
    "custom",
    { pickOne: true, required: true, models: ["slq"], noModel: false, src: "playbook.md §8 (pro trend / counter trend: pick one)" },
    setups.tags.filter((t) => t.pick?.group === "slq trend").map(setupTag("slq-trend")),
  ),
  category(
    "slq-context",
    "SLQ context",
    "custom",
    { pickOne: true, required: false, models: ["slq"], noModel: false, src: "playbook.md §8 (pd swept: optional)" },
    setups.tags.filter((t) => t.pick?.group === "slq pd").map(setupTag("slq-context")),
  ),
  category(
    "discretion",
    "Discretion",
    "custom",
    { pickOne: false, required: false, models: [], noModel: true, src: "audit_rubric.md §4 Setups (v3.6); playbook.md §8" },
    setups.tags
      .filter((t) => t.value === "discretion")
      .map((t) => ({
        ...libraryTag("discretion", t, [], true),
        description:
          "A trade that deliberately breaks part of a model's rules (for example entering early without confirmation), or an idea outside the playbook; full reasoning required; max 0.5% risk (more = star IV fail).",
      })),
  ),
  copied("trend", "custom", false, false),
  copied("premiumDiscount", "custom", false, false),
  copied("poi", "custom", false, false),
  copied("news", "custom", false, false),
  copied("mistakes", "mistakes", false, false),
];
