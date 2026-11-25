/**
 * The five-star review verdict used by the fixture-month screens until Phase 4 grades trades
 * against the user's models (core `models/`). Any automatic fail makes the verdict "Rule break"
 * whatever the stars (Q18; audit_rubric §1), and the fail stays a separate flag on the review.
 */
import { verdictForStars, type AutomaticFailId, type RatingVerdict } from "../config/rubric";

/** `automaticFails`: the review's fails, or just whether it has any. */
export function reviewVerdict(passed: number, automaticFails: readonly AutomaticFailId[] | boolean): RatingVerdict {
  const fromStars = verdictForStars(passed);
  const failed = typeof automaticFails === "boolean" ? automaticFails : automaticFails.length > 0;
  return failed ? "rule-break" : fromStars;
}
