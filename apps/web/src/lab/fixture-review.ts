/**
 * How the lab shows the fixture month's reviews, read from the model templates (Phase 4A-ii): the
 * graded sections (Ikram's five stars), each model's pass mark, and its hard rules (the automatic
 * fails). The old hard-coded rubric config is retired, so nothing here states a rule of its own
 * (CLAUDE.md non-negotiable 1). The fixture rows keep their star numbers and failed stars as data.
 */
import { MODEL_TEMPLATES, TAG_LIBRARY_TEMPLATE, type ModelTemplateKey, type TradingModel } from "@chartemis/core";
import type { StarGrade } from "@/components/star-rating";

export type FixtureModelName = "SLQ" | "Traditional SMC" | "SMC 2.0";
export const TEMPLATE_KEY_OF: Readonly<Record<FixtureModelName, ModelTemplateKey>> = { SLQ: "slq", "Traditional SMC": "smc", "SMC 2.0": "smc-2-0" };
export const templateOf = (model: FixtureModelName) => MODEL_TEMPLATES.find((m) => m.key === TEMPLATE_KEY_OF[model])!;

const NUMERALS = ["I", "II", "III", "IV", "V"] as const;

export interface Section {
  /** 1-based. */
  readonly star: number;
  /** I–V only when the model has exactly five graded sections (design-direction, 25 Nov 2026). */
  readonly numeral: string | null;
  readonly title: string;
}

/** A model's graded sections, in order. */
export function gradedSections(model: Pick<TradingModel, "groups">): Section[] {
  const graded = model.groups.filter((g) => g.graded && !g.archived);
  return graded.map((g, i) => ({ star: i + 1, numeral: graded.length === NUMERALS.length ? NUMERALS[i]! : null, title: g.title }));
}

/** The fixture month's sections: the three templates share them (checked in fixture-review.test.ts). */
export const FIXTURE_SECTIONS: readonly Section[] = gradedSections(MODEL_TEMPLATES[0]!);

/** A fixture model's pass mark (the share of graded sections a review must pass). */
export const passMarkOf = (model: FixtureModelName): number | null => templateOf(model).passMark;

/** One review's section grades, from the fixture's failed stars and their stated reasons. */
export function sectionGrades(failedStars: readonly number[], reasons: Partial<Record<number, string>> = {}): StarGrade[] {
  return FIXTURE_SECTIONS.map((s) => ({ ...s, passed: !failedStars.includes(s.star), ...(reasons[s.star] ? { reason: reasons[s.star] } : {}) }));
}

/** The fixtures name an automatic fail by the Mistakes tag it adds (audit_rubric §1 pairs them). */
export type FixtureAutoFail = "no dxy confirmation" | "dual sweep violation" | "wrong trigger";

const MISTAKE_VALUE = new Map(TAG_LIBRARY_TEMPLATE.flatMap((c) => c.tags.map((t) => [t.id, t.value] as const)));

export interface HardRule {
  readonly id: string;
  readonly text: string;
  /** The Mistakes tag a miss adds. */
  readonly mistake: string | null;
}

/** A model's hard rules (a miss is a rule break whatever the score, Q18), in order. */
export function hardRules(model: FixtureModelName): HardRule[] {
  return templateOf(model)
    .groups.flatMap((g) => g.rules)
    .filter((r) => r.kind === "hard" && !r.archived)
    .map((r) => ({ id: r.id, text: r.text, mistake: r.mistakeTagId ? (MISTAKE_VALUE.get(r.mistakeTagId) ?? null) : null }));
}

/** The hard rule a fixture's automatic fail missed; throws when the model has no such rule (e.g. dual sweep on Traditional SMC). */
export function hardRuleFor(model: FixtureModelName, fail: FixtureAutoFail): HardRule {
  const rule = hardRules(model).find((r) => r.mistake === fail);
  if (!rule) throw new RangeError(`${model} has no hard rule adding "${fail}"`);
  return rule;
}
