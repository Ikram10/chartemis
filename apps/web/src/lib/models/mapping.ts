/**
 * Rows of migration 0015 ⇄ core shapes (pure, no I/O). Order is `sort` then id, as in SQL; scope
 * rows become a model list (none = every model).
 */
import type { AppliesTo, AutoCheck, LibraryCategory, LibraryTag, ModelRule, ModelRuleGroup, RuleKind, TagCategoryKind, TagLibrary } from "@chartemis/core";

const AUTO_CHECKS: ReadonlySet<string> = new Set(["stop", "risk-cap", "window"] satisfies AutoCheck[]);
import type { ModelEntry } from "@/components/models-next/store";
import type { Tables } from "@/lib/supabase/database.types";

export type ModelRow = Pick<Tables<"models">, "id" | "name" | "slug" | "description" | "sort" | "min_r" | "pass_mark" | "template_key" | "archived_at" | "rev">;
export type GroupRow = Pick<Tables<"rule_groups">, "id" | "model_id" | "title" | "graded" | "sort" | "archived_at" | "rev">;
export type RuleRow = Pick<Tables<"rules">, "id" | "model_id" | "group_id" | "text" | "detail" | "kind" | "applies_to" | "mistake_tag_id" | "sort" | "archived_at" | "rev"> & { readonly auto_check?: string | null };
export type CategoryRow = Pick<
  Tables<"tag_categories">,
  "id" | "label" | "description" | "kind" | "pick_one" | "required" | "no_model" | "sort" | "archived_at" | "rev"
>;
export type TagRow = Pick<Tables<"tags">, "id" | "category_id" | "value" | "description" | "aliases" | "no_model" | "sort" | "archived_at" | "rev">;
export type ScopeRow = { readonly owner: string; readonly model_id: string };

export interface LibraryRows {
  readonly models: readonly ModelRow[];
  readonly groups: readonly GroupRow[];
  readonly rules: readonly RuleRow[];
  readonly categories: readonly CategoryRow[];
  readonly tags: readonly TagRow[];
  readonly categoryScopes: readonly ScopeRow[];
  readonly tagScopes: readonly ScopeRow[];
}

export interface SavedLibrary {
  readonly entries: readonly ModelEntry[];
  readonly library: TagLibrary;
  /** Every row's rev, by id, for the editor's optimistic saves. */
  readonly revs: Readonly<Record<string, number>>;
}

const bySort = <T extends { sort: number; id: string }>(a: T, b: T) => a.sort - b.sort || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function scopes(rows: readonly ScopeRow[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const r of rows) out.set(r.owner, [...(out.get(r.owner) ?? []), r.model_id]);
  return out;
}

export function savedLibrary(rows: LibraryRows): SavedLibrary {
  const revs: Record<string, number> = {};
  const rulesOf = new Map<string, ModelRule[]>();
  for (const r of [...rows.rules].sort(bySort)) {
    revs[r.id] = r.rev;
    const rule: ModelRule = {
      id: r.id,
      text: r.text,
      ...(r.detail ? { detail: r.detail } : {}),
      kind: r.kind as RuleKind,
      appliesTo: r.applies_to as AppliesTo,
      mistakeTagId: r.mistake_tag_id,
      archived: r.archived_at !== null,
      // V1.1 P1-10 (0028): only when set, so the seeded rows still equal the templates.
      ...(r.auto_check && AUTO_CHECKS.has(r.auto_check) ? { autoCheck: r.auto_check as AutoCheck } : {}),
    };
    rulesOf.set(r.group_id, [...(rulesOf.get(r.group_id) ?? []), rule]);
  }
  const groupsOf = new Map<string, ModelRuleGroup[]>();
  for (const g of [...rows.groups].sort(bySort)) {
    revs[g.id] = g.rev;
    groupsOf.set(g.model_id, [...(groupsOf.get(g.model_id) ?? []), { id: g.id, title: g.title, graded: g.graded, archived: g.archived_at !== null, rules: rulesOf.get(g.id) ?? [] }]);
  }
  const entries: ModelEntry[] = [...rows.models].sort(bySort).map((m) => {
    revs[m.id] = m.rev;
    return {
      slug: m.slug,
      templateKey: m.template_key,
      model: {
        id: m.id,
        name: m.name,
        description: m.description,
        passMark: m.pass_mark,
        minR: m.min_r,
        archived: m.archived_at !== null,
        groups: groupsOf.get(m.id) ?? [],
      },
    };
  });

  const tagScopes = scopes(rows.tagScopes);
  const tagsOf = new Map<string, LibraryTag[]>();
  for (const t of [...rows.tags].sort(bySort)) {
    revs[t.id] = t.rev;
    const tag: LibraryTag = {
      id: t.id,
      value: t.value,
      ...(t.description ? { description: t.description } : {}),
      ...(t.aliases.length ? { aliases: t.aliases } : {}),
      models: tagScopes.get(t.id) ?? [],
      noModel: t.no_model,
      archived: t.archived_at !== null,
    };
    tagsOf.set(t.category_id, [...(tagsOf.get(t.category_id) ?? []), tag]);
  }
  const categoryScopes = scopes(rows.categoryScopes);
  const library: LibraryCategory[] = [...rows.categories].sort(bySort).map((c) => {
    revs[c.id] = c.rev;
    return {
      id: c.id,
      label: c.label,
      ...(c.description ? { description: c.description } : {}),
      kind: c.kind as TagCategoryKind,
      pickOne: c.pick_one,
      required: c.required,
      models: categoryScopes.get(c.id) ?? [],
      noModel: c.no_model,
      archived: c.archived_at !== null,
      tags: tagsOf.get(c.id) ?? [],
    };
  });
  return { entries, library, revs };
}
