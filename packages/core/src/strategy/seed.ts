/**
 * The payload for `seed_strategies` (migration 0012): version 1 of the taxonomy and of each model,
 * built from the same constants the doc tests check, so the seed and the docs can't drift
 * (Phase 3 choice 3). Shaped like the table columns, so the SQL only copies fields.
 */

import { MODEL_IDS, MODEL_LABELS, RUBRIC_STARS, RUBRIC_VERSION } from "../config/rubric";
import type { ModelId } from "../config/rules";
import { TAXONOMY_VERSION, type TagScope } from "../config/taxonomy";
import { defaultStrategyContent, defaultTaxonomyContent, type OutcomeScope } from "./content";

export interface SeedTag {
  readonly value: string;
  readonly description: string | null;
  readonly aliases: readonly string[];
  readonly setup_model: TagScope | null;
  readonly pick_group: string | null;
  readonly pick_required: boolean | null;
  readonly models: readonly TagScope[] | null;
  readonly sort: number;
}

export interface SeedCategory {
  readonly key: string;
  readonly label: string;
  readonly description: string | null;
  readonly src: string;
  readonly models: readonly TagScope[] | null;
  readonly sort: number;
  readonly tags: readonly SeedTag[];
}

export interface SeedStrategy {
  readonly model: ModelId;
  readonly name: string;
  readonly sort: number;
  readonly source: string;
  readonly criteria: readonly { readonly star: number; readonly criterion: string }[];
  readonly auto_fails: readonly { readonly key: string; readonly label: string; readonly mistake_tag: string; readonly sort: number }[];
  readonly rule_groups: readonly { readonly title: string; readonly sort: number; readonly rules: readonly { readonly title: string; readonly outcome_scope: OutcomeScope; readonly sort: number }[] }[];
}

export interface SeedPayload {
  readonly taxonomy: { readonly source: string; readonly categories: readonly SeedCategory[] };
  readonly strategies: readonly SeedStrategy[];
}

export const STRATEGY_SOURCE = `audit_rubric.md ${RUBRIC_VERSION} §1`;
export const TAXONOMY_SOURCE = `audit_rubric.md ${RUBRIC_VERSION} §4; playbook.md §8; taxonomy ${TAXONOMY_VERSION}`;

export function seedPayload(): SeedPayload {
  const categories: SeedCategory[] = defaultTaxonomyContent().categories.map((c, i) => ({
    key: c.id,
    label: c.label,
    description: c.description ?? null,
    src: c.src,
    models: c.models ?? null,
    sort: i + 1,
    tags: c.tags.map((t, j) => ({
      value: t.value,
      description: t.description ?? null,
      aliases: t.aliases ?? [],
      setup_model: t.model ?? null,
      pick_group: t.pick?.group ?? null,
      pick_required: t.pick?.required ?? null,
      models: t.models ?? null,
      sort: j + 1,
    })),
  }));

  const strategies: SeedStrategy[] = MODEL_IDS.map((model, i) => {
    const content = defaultStrategyContent(model);
    return {
      model,
      name: MODEL_LABELS[model],
      sort: i + 1,
      source: STRATEGY_SOURCE,
      criteria: RUBRIC_STARS.map((s) => ({ star: s.star, criterion: content.criteria[s.star] })),
      auto_fails: content.automaticFails.map((f, j) => ({ key: f.key, label: f.label, mistake_tag: f.mistakeTag, sort: j + 1 })),
      rule_groups: [],
    };
  });

  return { taxonomy: { source: TAXONOMY_SOURCE, categories }, strategies };
}
