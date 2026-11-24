/**
 * The review verdict with automatic fails (Ikram, 24 Nov 2026, Q18; audit_rubric §1): any automatic
 * fail makes the verdict "Rule break, review required" whatever the stars, and adds its Mistakes tag.
 * The fail stays a separate flag on the review, never a star (CLAUDE.md non-negotiable 2).
 */

import { verdictForStars, type AutomaticFailId, type RatingVerdict } from "../config/rubric";
import type { AutoFailContent } from "./content";

/** `automaticFails`: the review's fails, or just whether it has any. */
export function reviewVerdict(passed: number, automaticFails: readonly AutomaticFailId[] | boolean): RatingVerdict {
  const fromStars = verdictForStars(passed);
  const failed = typeof automaticFails === "boolean" ? automaticFails : automaticFails.length > 0;
  return failed ? "rule-break" : fromStars;
}

/**
 * The Mistakes tags the review's automatic fails add, in the version's order, each once.
 * `fails` is the graded model version's own list, so a fail that does not apply to the model
 * (dual sweep on Traditional SMC) or was reworded in a later version is handled by the version the
 * review was graded on (non-negotiable 3). Throws for a fail the version does not have.
 */
export function mistakeTagsFor(automaticFails: readonly AutomaticFailId[], fails: readonly AutoFailContent[]): string[] {
  for (const id of automaticFails) {
    if (!fails.some((f) => f.key === id)) throw new RangeError(`automatic fail "${id}" is not in this version`);
  }
  return [...new Set(fails.filter((f) => automaticFails.includes(f.key)).map((f) => f.mistakeTag))];
}
