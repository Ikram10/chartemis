/**
 * A review's verdict and A+ from its section score, for the screens that show a stored grade (the
 * star rating, the Notebook list). The same order as core `verdictOf` / `isAPlusGrade`:
 * - a discretionary trade is "Discretionary" (Q101);
 * - a risk above the cap is a rule break (Q120);
 * - a missed hard rule (automatic fail) is a rule break whatever the score (Q18);
 * - otherwise the score against the model's pass mark (Q-B; templates: 4 of 5).
 * A+ (Q17, Q79, Q80): every section passed, no hard rule missed, not discretionary, within the cap,
 * and no unresolved No stop or Data quality flag.
 */
import { isAPlusScore, meetsPassMark, type Verdict } from "@chartemis/core";

export interface SectionScore {
  readonly passed: number;
  readonly total: number;
  /** The model's pass mark (share of sections); null = no pass mark, so only hard rules can break (core `meetsPassMark`). */
  readonly passMark: number | null;
  readonly automaticFail: boolean;
  readonly discretionary?: boolean;
  readonly overRiskCap?: boolean;
  readonly unresolvedDataFlag?: boolean;
}

export type ShownVerdict = Exclude<Verdict, "open">;

export function sectionVerdict(s: SectionScore): { readonly verdict: ShownVerdict; readonly aPlus: boolean } {
  const discretionary = s.discretionary ?? false;
  const overRiskCap = s.overRiskCap ?? false;
  const verdict: ShownVerdict = discretionary
    ? "discretionary"
    : overRiskCap || s.automaticFail || !meetsPassMark({ passed: s.passed, total: s.total }, s.passMark)
      ? "rule-break"
      : "ok";
  const aPlus = isAPlusScore({
    complete: true,
    passed: s.passed,
    total: s.total,
    hardMisses: s.automaticFail ? 1 : 0,
    discretionary,
    overRiskCap,
    unresolvedDataFlag: s.unresolvedDataFlag ?? false,
  });
  return { verdict, aPlus };
}
