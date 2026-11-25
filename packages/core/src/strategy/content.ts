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
import { taxonomyDiff } from "./diff";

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

/** A Mistakes tag that a model's current automatic fail adds (Q18), for the taxonomy publish checks. */
export interface TagInUse {
  readonly tag: string;
  readonly model: ModelId;
}

/**
 * Categories the editor can't change (3C-ii): Execution Window and Session are derived from the open
 * time (design-direction §4), and the Model category lists the three models, fixed in V1.
 */
export const LOCKED_CATEGORIES: Readonly<Record<string, string>> = {
  model: "lists the three models, which are fixed",
  executionWindow: "is derived from the open time",
  session: "is derived from the open time",
};

/** A category key the database accepts (migration 0012, `tag_categories.key`). */
export const CATEGORY_KEY = /^[a-z][A-Za-z0-9]{0,39}$/;
export const TAXONOMY_LIMITS = { label: 60, value: 80, description: 1000 } as const;

/**
 * Problems that stop a taxonomy version from being published, mirroring `publish_taxonomy_draft`
 * (migration 0012, `taxonomy_version_problem`) and `save_taxonomy_draft` (0014):
 * - a Setups and a Mistakes category;
 * - every Setups tag names its model, and no other tag does;
 * - a pick group is all required or all optional;
 * - no model listed twice on a category or tag;
 * - category keys and names, and tag names within a category, unique ignoring case; names on one
 *   line and not blank; lengths the database accepts;
 * - with `inUse` (the Mistakes tags the models' current automatic fails add), each one still a
 *   Mistakes tag and still used on that model (Q55 in reverse);
 * - with `base` (the version the draft came from), the locked categories unchanged and still there,
 *   and each tag's lineage one the base had in the same category (Q103).
 */
export function taxonomyProblems(content: TaxonomyContent, inUse: readonly TagInUse[] = [], base?: TaxonomyContent): string[] {
  const problems: string[] = [];
  const ids = content.categories.map((c) => c.id);
  if (!ids.includes("setups") || !ids.includes("mistakes")) problems.push("a taxonomy needs its Setups and Mistakes categories");

  const lower = (s: string) => s.trim().toLowerCase();
  const twice = (list?: readonly string[]) => list !== undefined && new Set(list).size !== list.length;
  const multiLine = (s: string) => /[\r\n]/.test(s);
  const { label: LABEL_MAX, value: VALUE_MAX, description: DESCRIPTION_MAX } = TAXONOMY_LIMITS;
  if (twice(ids.map(lower))) problems.push("two categories share a key");
  if (twice(content.categories.map((c) => lower(c.label)).filter(Boolean))) problems.push("two categories share a name");

  const picks = new Map<string, Set<boolean>>();
  for (const c of content.categories) {
    const name = c.label.trim() || "A category";
    if (!CATEGORY_KEY.test(c.id)) problems.push(`${name} has a key the database can't store`);
    if (!c.label.trim()) problems.push("a category has no name");
    else if (multiLine(c.label)) problems.push(`${name}: the name must be one line`);
    else if (c.label.trim().length > LABEL_MAX) problems.push(`${name}: the name is longer than ${LABEL_MAX} characters`);
    if ((c.description?.length ?? 0) > DESCRIPTION_MAX) problems.push(`${name}: the description is longer than ${DESCRIPTION_MAX} characters`);
    if (twice(c.models)) problems.push(`${name} lists a model twice`);
    if (c.models && c.models.length === 0) problems.push(`${name} must be used on at least one model`);
    if (twice(c.tags.map((t) => lower(t.value)).filter(Boolean))) problems.push(`two tags in ${name} share a name`);
    if (twice(c.tags.flatMap((t) => (t.lineage ? [t.lineage] : [])))) problems.push(`two tags in ${name} are the same tag`);
    for (const t of c.tags) {
      const where = `${name} / ${t.value.trim() || "a tag"}`;
      if (!t.value.trim()) problems.push(`a tag in ${name} has no name`);
      else if (multiLine(t.value)) problems.push(`${where}: the name must be one line`);
      else if (t.value.trim().length > VALUE_MAX) problems.push(`${where}: the name is longer than ${VALUE_MAX} characters`);
      if ((t.description?.length ?? 0) > DESCRIPTION_MAX) problems.push(`${where}: the description is longer than ${DESCRIPTION_MAX} characters`);
      const aliases = t.aliases ?? [];
      if (aliases.some((a) => a !== a.trim() || !a || a.length > VALUE_MAX || multiLine(a)) || twice(aliases.map(lower))) problems.push(`${where}: an older name must be one trimmed line of 1 to ${VALUE_MAX} characters, listed once`);
      if ((c.id === "setups") !== (t.model !== undefined)) problems.push(`${where}: only Setups tags name a model, and each one does`);
      if (twice(t.models)) problems.push(`${where} lists a model twice`);
      if (t.models && t.models.length === 0) problems.push(`${where} must be used on at least one model`);
      if (t.pick && c.id !== "setups") problems.push(`${where}: only Setups tags have a pick group (playbook §8)`);
      if (t.pick) picks.set(t.pick.group, (picks.get(t.pick.group) ?? new Set()).add(t.pick.required));
    }
  }
  for (const [group, flags] of picks) if (flags.size > 1) problems.push(`the ${group} pick group mixes required and optional tags`);

  const mistakes = content.categories.find((c) => c.id === "mistakes")?.tags.map((t) => t.value) ?? [];
  const dropped = new Set<string>();
  for (const { tag, model } of inUse) {
    if (!mistakes.includes(tag)) {
      if (!dropped.has(tag)) problems.push(`the Mistakes tag "${tag}" is used by an automatic fail`);
      dropped.add(tag);
      continue;
    }
    const inScope = tagsForModel(content, model).find((c) => c.id === "mistakes")?.tags.some((t) => t.value === tag) ?? false;
    if (!inScope) problems.push(`the Mistakes tag "${tag}" is added by an automatic fail on ${modelLabel(model)}, so it must stay used there`);
  }

  if (base) {
    for (const [id, why] of Object.entries(LOCKED_CATEGORIES)) {
      const before = base.categories.find((c) => c.id === id);
      if (!before) continue;
      const after = content.categories.find((c) => c.id === id);
      if (!after) problems.push(`${before.label} ${why}, so it can't be removed`);
      else if (taxonomyDiff({ categories: [before] }, { categories: [after] }).length > 0) problems.push(`${before.label} ${why}, so it can't be edited`);
    }
    for (const c of content.categories) {
      const before = base.categories.find((b) => b.id === c.id);
      const known = new Set(before?.tags.flatMap((t) => (t.lineage ? [t.lineage] : [])) ?? []);
      for (const t of c.tags) if (t.lineage && !known.has(t.lineage)) problems.push(`${c.label} / ${t.value}: this tag came from another category or version`);
      // The doc a category came from; a new category has none (0014).
      if (before ? c.src !== before.src : c.src !== "") problems.push(`${c.label}: the source line can't change`);
      if (c.id in LOCKED_CATEGORIES || !before) continue;
      // Q110: the playbook sets which models a category and its tags apply to, each setup's model and
      // the pick groups. Kept categories and tags keep them; only new tags choose their own.
      if (!sameScope(before.models, c.models)) problems.push(`${c.label}: the models it is used on are set by the playbook, so they can't change`);
      for (const t of c.tags) {
        const bt = t.lineage ? before.tags.find((x) => x.lineage === t.lineage) : undefined;
        if (bt && (!sameScope(bt.models, t.models) || bt.model !== t.model || pickKey(bt) !== pickKey(t))) {
          problems.push(`${c.label} / ${t.value}: its models, setup and pick group are set by the playbook, so they can't change`);
        } else if (!bt && t.pick) problems.push(`${c.label} / ${t.value}: a new tag can't join a pick group`);
      }
      for (const bt of before.tags) {
        if (bt.pick && !c.tags.some((t) => t.lineage !== undefined && t.lineage === bt.lineage)) {
          problems.push(`${c.label} / ${bt.value} is in the ${bt.pick.group} pick group, so it can't be removed`);
        }
      }
    }
    // Q110: every model and discretion trade needs a setup tag (playbook §8), so the last one can't go.
    for (const scope of SETUP_SCOPES) {
      if (hasPlainSetup(base, scope) && !hasPlainSetup(content, scope)) problems.push(`every ${scope === "discretion" ? "discretion" : modelLabel(scope)} trade needs a setup tag, so the last one can't be removed`);
    }
  }
  return problems;
}

const SETUP_SCOPES: readonly TagScope[] = ["slq", "smc", "smc 2.0", "discretion"];
const sameScope = (a?: readonly TagScope[], b?: readonly TagScope[]) => (a ? [...a].sort().join("|") : "*") === (b ? [...b].sort().join("|") : "*");
const pickKey = (t: { pick?: { group: string; required: boolean } }) => (t.pick ? `${t.pick.group}|${t.pick.required}` : "");
/** A setup tag of the scope that is not a context pick (pro trend / counter trend / pd swept), in a Setups category that applies to it. */
const hasPlainSetup = (x: TaxonomyContent, scope: TagScope) => {
  const setups = x.categories.find((c) => c.id === "setups");
  return !!setups && (!setups.models || setups.models.includes(scope)) && setups.tags.some((t) => t.model === scope && !t.pick && (!t.models || t.models.includes(scope)));
};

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
