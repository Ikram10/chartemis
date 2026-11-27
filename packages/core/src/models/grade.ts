/**
 * Grading a trade against its model (Phase 3R decisions Q-B, Rule break, Q101):
 * - a rule applies when it is a Check or Hard rule and its applies-to matches the outcome; a Check
 *   can also be marked "na" for this trade (a Hard rule can't: an automatic fail applies whatever
 *   the stars, audit_rubric §1, so "na" on it stays undecided); Info rules never count;
 * - with at least one graded section, the score is sections passed ÷ sections that have an
 *   applicable rule; a section passes only when every applicable rule in it is met;
 * - otherwise the score is applicable rules met ÷ applicable rules;
 * - the verdict is "discretionary" for a discretionary trade, else "rule-break" when any
 *   applicable hard rule is missed or the score is below the pass mark, else "ok";
 *   "open" while an applicable rule is still undecided, or when nothing applies at all.
 */
import { activeGroups, type ModelRule, type Outcome, type TradingModel } from "./types";

export type RuleResult = "met" | "missed" | "na";
/** Results by rule id. A rule with no entry is undecided. */
export type RuleResults = Readonly<Record<string, RuleResult>>;

export type SectionStatus = "passed" | "failed" | "open" | "none";
export type Verdict = "ok" | "rule-break" | "discretionary" | "open";

export interface GradeScore {
  readonly basis: "sections" | "rules";
  readonly passed: number;
  readonly total: number;
  /** Every applicable rule has a result. */
  readonly complete: boolean;
  /** Per graded section (basis "sections" only), in order. */
  readonly sections: readonly { readonly groupId: string; readonly status: SectionStatus }[];
  /** Applicable hard rules that were missed. */
  readonly hardMisses: readonly string[];
}

export function ruleApplies(rule: ModelRule, outcome: Outcome, results: RuleResults): boolean {
  if (rule.kind === "info") return false;
  if (rule.kind === "check" && results[rule.id] === "na") return false;
  return rule.appliesTo === "always" || rule.appliesTo === outcome;
}

function sectionStatus(rules: readonly ModelRule[], outcome: Outcome, results: RuleResults): SectionStatus {
  const applicable = rules.filter((r) => ruleApplies(r, outcome, results));
  if (applicable.length === 0) return "none";
  if (applicable.some((r) => results[r.id] === "missed")) return "failed";
  if (applicable.some((r) => results[r.id] !== "met")) return "open";
  return "passed";
}

/** Results that can't be recorded: "na" on a Hard rule. */
export function resultProblems(model: TradingModel, results: RuleResults): string[] {
  return activeGroups(model)
    .flatMap((g) => g.rules)
    .filter((r) => r.kind === "hard" && results[r.id] === "na")
    .map((r) => `"${r.text}" is a hard rule, so it can't be marked not applicable.`);
}

export function gradeScore(model: TradingModel, results: RuleResults, outcome: Outcome): GradeScore {
  const groups = activeGroups(model);
  const applicable = groups.flatMap((g) => g.rules).filter((r) => ruleApplies(r, outcome, results));
  const hardMisses = applicable.filter((r) => r.kind === "hard" && results[r.id] === "missed").map((r) => r.id);
  const complete = applicable.every((r) => results[r.id] === "met" || results[r.id] === "missed");

  const graded = groups.filter((g) => g.graded);
  if (graded.length > 0) {
    const sections = graded.map((g) => ({ groupId: g.id, status: sectionStatus(g.rules, outcome, results) }));
    const counted = sections.filter((s) => s.status !== "none");
    return {
      basis: "sections",
      passed: counted.filter((s) => s.status === "passed").length,
      total: counted.length,
      complete,
      sections,
      hardMisses,
    };
  }
  return {
    basis: "rules",
    passed: applicable.filter((r) => results[r.id] === "met").length,
    total: applicable.length,
    complete,
    sections: [],
    hardMisses,
  };
}

/** Whether the score reaches the pass mark. A model with no pass mark, or nothing to score, passes. */
export function meetsPassMark(score: Pick<GradeScore, "passed" | "total">, passMark: number | null): boolean {
  if (passMark === null || score.total === 0) return true;
  // Compare whole counts, so 4 of 5 against 0.8 is exact.
  return score.passed >= Math.ceil(passMark * score.total - 1e-9);
}

export interface VerdictInput {
  readonly model: TradingModel;
  readonly results: RuleResults;
  readonly outcome: Outcome;
  /** A discretionary trade (Q101): graded so the skipped rules show, but its verdict is "discretionary". */
  readonly discretionary: boolean;
  /**
   * The trade's risk was above the risk cap in force (Q120): a rule break whatever the score,
   * except on a discretionary trade, whose verdict stays "discretionary" (Q101) with the flag shown.
   */
  readonly overRiskCap?: boolean;
}

/** The trade's risk in % of the balance before it; null when either is unknown. */
export function riskPctOf(risk: number | null, balanceBefore: number | null): number | null {
  if (risk === null || balanceBefore === null || !Number.isFinite(risk) || !Number.isFinite(balanceBefore) || !(balanceBefore > 0)) return null;
  return (risk / balanceBefore) * 100;
}

/**
 * Risk above the cap (Q120). Unknown or non-finite risk, or no cap, is never over it (the caller
 * shows that the cap can't be checked); exactly on the cap is within it, as in `tradeWithinMaxLoss`.
 */
export function isOverRiskCap(riskPct: number | null, capPct: number | null): boolean {
  return riskPct !== null && capPct !== null && Number.isFinite(riskPct) && Number.isFinite(capPct) && riskPct > capPct + 1e-9;
}

export function verdictOf({ model, results, outcome, discretionary, overRiskCap = false }: VerdictInput): Verdict {
  if (discretionary) return "discretionary";
  if (overRiskCap) return "rule-break";
  const score = gradeScore(model, results, outcome);
  if (score.hardMisses.length > 0) return "rule-break";
  if (!score.complete || score.total === 0) return "open";
  return meetsPassMark(score, model.passMark) ? "ok" : "rule-break";
}

export const VERDICT_LABELS: Readonly<Record<Verdict, string>> = {
  ok: "Within the rules",
  "rule-break": "Rule break, review required",
  discretionary: "Discretionary",
  open: "Not fully graded",
};

/**
 * An A+ execution (Q17, Q79, Q80): every applicable section or rule met, no hard rule missed, not
 * discretionary, risk checked (Q141) and within the cap (Q120), and no unresolved No stop or Data
 * quality flag.
 * Mistakes tags do not block it.
 */
export function isAPlusGrade(input: VerdictInput & { readonly unresolvedDataFlag: boolean; readonly riskChecked?: boolean }): boolean {
  const score = gradeScore(input.model, input.results, input.outcome);
  return isAPlusScore({
    complete: score.complete,
    passed: score.passed,
    total: score.total,
    hardMisses: score.hardMisses.length,
    discretionary: input.discretionary,
    overRiskCap: input.overRiskCap ?? false,
    unresolvedDataFlag: input.unresolvedDataFlag,
    ...(input.riskChecked === undefined ? {} : { riskChecked: input.riskChecked }),
  });
}

/** The same A+ test on a score already taken (a stored snapshot, a review view). */
export function isAPlusScore(s: {
  readonly complete: boolean;
  readonly passed: number;
  readonly total: number;
  readonly hardMisses: number;
  readonly discretionary: boolean;
  readonly overRiskCap: boolean;
  readonly unresolvedDataFlag: boolean;
  /**
   * The risk was checked against a cap (Q141, Ikram 27 Nov 2026): a cap in force and the trade's
   * risk % known. False withholds A+ ("risk checked and within the cap", design-direction §6).
   * Left out where the caller has no risk to check (the fixture screens, already checked at 1%).
   */
  readonly riskChecked?: boolean;
}): boolean {
  if (s.discretionary || s.unresolvedDataFlag || s.overRiskCap || s.riskChecked === false) return false;
  return s.complete && s.total > 0 && s.passed === s.total && s.hardMisses === 0;
}

/** The Mistakes tags the missed rules add, once each, in rule order. */
export function missedRuleTags(model: TradingModel, results: RuleResults, outcome: Outcome): readonly string[] {
  const tags: string[] = [];
  for (const group of activeGroups(model))
    for (const rule of group.rules)
      if (rule.mistakeTagId && ruleApplies(rule, outcome, results) && results[rule.id] === "missed" && !tags.includes(rule.mistakeTagId))
        tags.push(rule.mistakeTagId);
  return tags;
}
