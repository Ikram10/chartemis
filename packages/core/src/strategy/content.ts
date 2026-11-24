/**
 * What one version of a model holds, and what one taxonomy version holds (Phase 3, Ikram 24 Nov 2026).
 * The same shapes serve the seed, the database rows (after mapping) and the version diff.
 *
 * - A model version: the five rubric criteria (audit_rubric §1), the automatic fails that apply to
 *   the model, and the model's own checklist (Q99), which starts empty.
 * - A taxonomy version: the tag categories and tags, shared by all three models and by discretion
 *   trades, because tags are shared (Q69).
 */

import { AUTOMATIC_FAILS, automaticFailsFor, MODEL_LABELS, RUBRIC_CRITERIA, RUBRIC_STARS, type AutomaticFailId, type StarNumber } from "../config/rubric";
import type { ModelId } from "../config/rules";
import { TAXONOMY, type TagCategory, type TagScope } from "../config/taxonomy";

/** Which trades a checklist rule is checked on (Q99): every trade, or winners, losers or breakevens only. */
export type OutcomeScope = "always" | "winner" | "loser" | "breakeven";
export const OUTCOME_SCOPES: readonly OutcomeScope[] = ["always", "winner", "loser", "breakeven"];
/** How the app and the diff name each scope. */
export const OUTCOME_SCOPE_LABELS: Readonly<Record<OutcomeScope, string>> = { always: "Every trade", winner: "Winners", loser: "Losers", breakeven: "Breakevens" };

export interface ChecklistRule {
  readonly title: string;
  readonly scope: OutcomeScope;
}

export interface ChecklistGroup {
  readonly title: string;
  readonly rules: readonly ChecklistRule[];
}

export interface AutoFailContent {
  readonly key: AutomaticFailId;
  readonly label: string;
  /** The Mistakes tag the fail adds to the trade (Q18). */
  readonly mistakeTag: string;
}

export interface StrategyContent {
  readonly model: ModelId;
  readonly criteria: Readonly<Record<StarNumber, string>>;
  /** Only the fails that apply to the model. */
  readonly automaticFails: readonly AutoFailContent[];
  readonly checklist: readonly ChecklistGroup[];
}

export interface TaxonomyContent {
  readonly categories: readonly TagCategory[];
}

const STARS: readonly StarNumber[] = RUBRIC_STARS.map((s) => s.star);

/** Version 1 of a model, from the rubric constants the doc test checks. The checklist starts empty (Q99). */
export function defaultStrategyContent(model: ModelId): StrategyContent {
  return {
    model,
    criteria: Object.fromEntries(STARS.map((star) => [star, RUBRIC_CRITERIA[model][star]])) as Record<StarNumber, string>,
    automaticFails: automaticFailsFor(model).map((f) => ({ key: f.id, label: f.label, mistakeTag: f.mistakeTag })),
    checklist: [],
  };
}

/** Version 1 of the taxonomy (audit_rubric §4, playbook §8). */
export const defaultTaxonomyContent = (): TaxonomyContent => ({ categories: TAXONOMY });

/** The model's display name, for diffs and titles. */
export const modelLabel = (model: ModelId): string => MODEL_LABELS[model];

/**
 * Problems that stop a model version from being published, mirroring the checks in
 * `publish_draft` (migration 0012, `strategy_version_problem`) and the table constraints:
 * - five non-blank criteria, each on one line (Q107: audit_rubric §1 is a table);
 * - fails not listed twice, with a label, each adding only its own Mistakes tag (Q108, Q109);
 * - dual sweep is not a fail on Traditional SMC (audit_rubric §1);
 * - with `taxonomy`, each fail's Mistakes tag is in its Mistakes category (Q18) and in scope for the model (Q55);
 * - checklist groups and rules with titles, unique within their level.
 */
export function strategyProblems(content: StrategyContent, taxonomy?: TaxonomyContent): string[] {
  const problems: string[] = [];
  for (const star of STARS) if (!content.criteria[star]?.trim()) problems.push(`star ${star} has no criterion`);
  for (const star of STARS) if (/[\r\n]/.test(content.criteria[star] ?? "")) problems.push(`star ${star} must be one line`);
  if (content.model === "smc" && content.automaticFails.some((f) => f.key === "dual-sweep")) {
    problems.push("dual sweep is not an automatic fail on Traditional SMC");
  }
  if (taxonomy) {
    const mistakes = taxonomy.categories.find((c) => c.id === "mistakes")?.tags.map((t) => t.value) ?? [];
    // Q55: a tag scoped to other models (dual sweep violation on Traditional SMC) can't be added by this model's fails.
    const inScope = tagsForModel(taxonomy, content.model).find((c) => c.id === "mistakes")?.tags.map((t) => t.value) ?? [];
    for (const f of content.automaticFails) {
      if (!f.mistakeTag.trim()) continue;
      if (!mistakes.includes(f.mistakeTag)) problems.push(`the Mistakes tag "${f.mistakeTag}" is not in the taxonomy`);
      else if (!inScope.includes(f.mistakeTag)) problems.push(`the Mistakes tag "${f.mistakeTag}" is not used on ${modelLabel(content.model)}`);
    }
  }
  const keys = content.automaticFails.map((f) => f.key);
  if (new Set(keys).size !== keys.length) problems.push("an automatic fail is listed twice");
  for (const f of content.automaticFails) {
    if (!f.label.trim()) problems.push(`automatic fail ${f.key} has no label`);
    if (!f.mistakeTag.trim()) problems.push(`automatic fail ${f.key} has no Mistakes tag`);
    const own = AUTOMATIC_FAILS.find((a) => a.id === f.key)?.mistakeTag;
    if (f.mistakeTag.trim() && own !== undefined && f.mistakeTag !== own) problems.push(`automatic fail ${f.key} adds only its own Mistakes tag, "${own}"`);
  }
  const groups = content.checklist.map((g) => g.title.trim().toLowerCase());
  if (new Set(groups).size !== groups.length) problems.push("two checklist groups share a title");
  for (const g of content.checklist) {
    if (!g.title.trim()) problems.push("a checklist group has no title");
    const rules = g.rules.map((r) => r.title.trim().toLowerCase());
    if (new Set(rules).size !== rules.length) problems.push(`two rules in ${g.title || "a group"} share a title`);
    for (const r of g.rules) {
      if (!r.title.trim()) problems.push(`a rule in ${g.title || "a group"} has no title`);
      if (!OUTCOME_SCOPES.includes(r.scope)) problems.push(`unknown outcome scope: ${r.scope}`);
    }
  }
  return problems;
}

/**
 * Problems that stop a taxonomy version from being published, mirroring `publish_taxonomy_draft`
 * (migration 0012, `taxonomy_version_problem`):
 * - a Setups and a Mistakes category;
 * - every Setups tag names its model, and no other tag does;
 * - a pick group is all required or all optional;
 * - no model listed twice on a category or tag;
 * - with `inUse` (the Mistakes tags the models' latest automatic fails add), none of them dropped.
 */
export function taxonomyProblems(content: TaxonomyContent, inUse: readonly string[] = []): string[] {
  const problems: string[] = [];
  const ids = content.categories.map((c) => c.id);
  if (!ids.includes("setups") || !ids.includes("mistakes")) problems.push("a taxonomy needs its Setups and Mistakes categories");

  const picks = new Map<string, Set<boolean>>();
  const twice = (list?: readonly string[]) => list !== undefined && new Set(list).size !== list.length;
  for (const c of content.categories) {
    if (twice(c.models)) problems.push(`${c.label} lists a model twice`);
    for (const t of c.tags) {
      if ((c.id === "setups") !== (t.model !== undefined)) problems.push(`${c.label} / ${t.value}: only Setups tags name a model, and each one does`);
      if (twice(t.models)) problems.push(`${c.label} / ${t.value} lists a model twice`);
      if (t.pick) picks.set(t.pick.group, (picks.get(t.pick.group) ?? new Set()).add(t.pick.required));
    }
  }
  for (const [group, flags] of picks) if (flags.size > 1) problems.push(`the ${group} pick group mixes required and optional tags`);

  const mistakes = content.categories.find((c) => c.id === "mistakes")?.tags.map((t) => t.value) ?? [];
  for (const tag of inUse) if (!mistakes.includes(tag)) problems.push(`the Mistakes tag "${tag}" is used by an automatic fail`);
  return problems;
}

/**
 * The categories and tags a model's trades carry (playbook §8): a category scoped to other models is
 * left out (SLQ has no Trend, POI or Premium/Discount), the Model category keeps only the model's own
 * tag, and Setups keeps only that model's setups. Works for discretion trades too (Q29).
 */
export function tagsForModel(taxonomy: TaxonomyContent, model: TagScope): TagCategory[] {
  return taxonomy.categories
    .filter((c) => !c.models || c.models.includes(model))
    .map((c) => ({
      ...c,
      tags: c.id === "model" ? c.tags.filter((t) => t.value === model) : c.tags.filter((t) => (!t.model || t.model === model) && (!t.models || t.models.includes(model))),
    }));
}
