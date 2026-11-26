/**
 * Entering a grade (3R-iii grading panel; Phase 4 reuses it). Pure helpers over `grade.ts`:
 * - `cycleResult`: one key press moves a rule Met → Missed → N/A → Met; N/A only on a Check
 *   (a Hard rule can't be not applicable, `resultProblems`); Info rules aren't graded;
 * - `allMet`: every undecided rule that applies becomes Met;
 * - `saveProblems`: what stops a grade from being saved, in plain words.
 *
 * `outcome` is null while the trade has no R (No stop): rules scoped to winners, losers or
 * breakevens can't be decided until the stop is set, so they wait. Nothing is assumed for them.
 */
import { ruleApplies, resultProblems, type RuleResult, type RuleResults } from "./grade";
import { activeGroups, type ModelRule, type Outcome, type TradingModel } from "./types";

/** The next result for one key press, or null for a rule that isn't graded (Info). */
export function cycleResult(rule: ModelRule, current: RuleResult | undefined): RuleResult | null {
  if (rule.kind === "info") return null;
  if (current === undefined) return "met";
  if (current === "met") return "missed";
  if (current === "missed") return rule.kind === "check" ? "na" : "met";
  return "met";
}

/** Whether a rule waits for the trade's result (no R yet). */
export const waitsForOutcome = (rule: ModelRule, outcome: Outcome | null): boolean => outcome === null && rule.kind !== "info" && rule.appliesTo !== "always";

/** The rules of a group a key press can change, in order: graded now, or a Check marked N/A. */
export const keyableRules = (rules: readonly ModelRule[], outcome: Outcome | null, results: RuleResults): ModelRule[] =>
  rules.filter((r) => gradable(r, outcome, results));

/** Whether a rule is graded on this trade now: it applies, or it is a Check marked N/A. */
export function gradable(rule: ModelRule, outcome: Outcome | null, results: RuleResults): boolean {
  if (rule.kind === "info" || waitsForOutcome(rule, outcome)) return false;
  if (rule.kind === "check" && results[rule.id] === "na") return true;
  return outcome === null ? rule.appliesTo === "always" : ruleApplies(rule, outcome, results);
}

/** Every undecided rule that applies becomes Met; decided ones are kept. */
export function allMet(model: TradingModel, results: RuleResults, outcome: Outcome | null): RuleResults {
  const next: Record<string, RuleResult> = { ...results };
  for (const group of activeGroups(model))
    for (const rule of group.rules) if (gradable(rule, outcome, results) && next[rule.id] === undefined) next[rule.id] = "met";
  return next;
}

export const NO_OUTCOME = "Set the stop to save: without it the trade has no R, so no result.";
export const NO_OUTCOME_SCOPED = "Set the stop to save, and to grade the rules that depend on the result.";

export interface SaveCheckInput {
  readonly model: TradingModel;
  readonly results: RuleResults;
  readonly reasons: Readonly<Record<string, string>>;
  readonly outcome: Outcome | null;
  /** Tag problems from `checkTags`, already in plain words. */
  readonly tagProblems?: readonly string[];
}

/** What stops the grade from being saved; empty when it can be saved. */
export function saveProblems({ model, results, reasons, outcome, tagProblems = [] }: SaveCheckInput): string[] {
  const out: string[] = [];
  const rules = activeGroups(model).flatMap((g) => g.rules);
  // A grade keeps the trade's result (win, loss or breakeven, decided on R): no R, nothing to save yet.
  if (outcome === null) out.push(rules.some((r) => waitsForOutcome(r, outcome)) ? NO_OUTCOME_SCOPED : NO_OUTCOME);
  const undecided = rules.filter((r) => gradable(r, outcome, results) && results[r.id] === undefined).length;
  if (undecided) out.push(undecided === 1 ? "1 rule still to grade." : `${undecided} rules still to grade.`);
  for (const r of rules)
    if (r.kind === "hard" && gradable(r, outcome, results) && results[r.id] === "missed" && !(reasons[r.id] ?? "").trim())
      out.push(`Give a reason for the missed hard rule "${r.text}".`);
  out.push(...resultProblems(model, results), ...tagProblems);
  return out;
}
