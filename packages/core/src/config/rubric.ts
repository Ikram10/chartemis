/**
 * Five-star audit rubric: the parts that are the same for every model.
 * Star names, rating scale, automatic fails and the A+ modifier are copied from
 * docs/trading/audit_rubric.md §1 (v3.4). The Roman numerals are a display convention from
 * docs/design/design-direction.md §2.2 and §6. Per-model criteria are seeded in Phase 3.
 *
 * Not decided, so not coded: what an automatic fail does to the verdict. The rubric lists the
 * automatic fails without a stated consequence (docs/00-handoff.md, open question 18).
 */

export type StarNumber = 1 | 2 | 3 | 4 | 5;

export interface RubricStar {
  readonly star: StarNumber;
  readonly numeral: "I" | "II" | "III" | "IV" | "V";
  /** Star title, as in the rubric table's first column. */
  readonly name: string;
}

/** audit_rubric.md §1, rubric table rows ⭐ 1 – ⭐ 5. */
export const RUBRIC_STARS: readonly RubricStar[] = [
  { star: 1, numeral: "I", name: "Context & Window" },
  { star: 2, numeral: "II", name: "Liquidity & DXY" },
  { star: 3, numeral: "III", name: "Trigger & Location" },
  { star: 4, numeral: "IV", name: "Execution & Risk" },
  { star: 5, numeral: "V", name: "Management" },
];

export type RatingVerdict = "a-plus-execution" | "acceptable" | "rule-break";

/** audit_rubric.md §1 "Rating scale": 5/5 = A+ execution · 4/5 = acceptable · 3/5 or below = rule break, review required. */
export const RATING_SCALE: Record<RatingVerdict, string> = {
  "a-plus-execution": "A+ execution",
  acceptable: "Acceptable",
  "rule-break": "Rule break, review required",
};

/** Verdict from the star count alone, per the rating scale. */
export function verdictForStars(passed: number): RatingVerdict {
  if (!Number.isInteger(passed) || passed < 0 || passed > 5) throw new RangeError("passed stars must be 0 to 5");
  if (passed === 5) return "a-plus-execution";
  if (passed === 4) return "acceptable";
  return "rule-break";
}

export type AutomaticFailId = "no-dxy-confirmation" | "dual-sweep" | "wrong-trigger";

/**
 * audit_rubric.md §1 "Automatic fail". A separate flag on the review, never a star
 * (CLAUDE.md non-negotiable 2). `mistakeTag` is the Mistakes tag in §4 with the same wording;
 * the docs do not say that an automatic fail sets the tag, so treat it as a suggestion.
 */
export const AUTOMATIC_FAILS: readonly { id: AutomaticFailId; label: string; mistakeTag: string }[] = [
  { id: "no-dxy-confirmation", label: "No DXY confirmation before entry", mistakeTag: "no dxy confirmation" },
  { id: "dual-sweep", label: "SLQ or SMC 2.0 taken after a dual sweep", mistakeTag: "dual sweep violation" },
  { id: "wrong-trigger", label: "Trigger doesn't match the logged model", mistakeTag: "wrong trigger" },
];

/** audit_rubric.md §1 "A+ modifier": noted in the review; absence does not cost a star. */
export const A_PLUS_MODIFIER = "Entry OB/FVG overlaps an LVN, VAH or VAL (FRVP)";
