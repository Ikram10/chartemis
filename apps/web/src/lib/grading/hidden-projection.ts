/**
 * Pure presentation projection & browser preference helpers for results-hidden grading (#174, H1–H4).
 *
 * Canonical grading (`gradeView`, `saveProblems`, `prepare`, `snapshotOf`) ALWAYS runs on the real
 * trade outcome so immutable `GradeSnapshot` records are identical whether graded hidden or revealed
 * (including `na` on non-applicable outcome-scoped rules). This module projects only what is shown
 * and interactive while `hiddenActive` (`hideResults && !revealed`) is true.
 */
import {
  activeGroups,
  checkTags,
  gradable,
  gradeScore,
  keyableRules,
  missedRuleTags,
  NO_OUTCOME,
  NO_OUTCOME_SCOPED,
  saveProblems,
  tagsForTrade,
  verdictOf,
  type GradeScore,
  type LetterGrade,
  type ModelRule,
  type Outcome,
  type RuleResults,
  type TradingModel,
  type Verdict,
} from "@chartemis/core";
import { RISK_CAP_TAG_SOURCE, type GradeDraft, type GradeView, type GradingSource } from "./engine";

/** Authoritative browser cookie for Hide results (H1 = A; zero SSR flash on reload). */
export const HIDE_RESULTS_COOKIE = "chartemis_grade_hide_results";
/** localStorage mirror for Hide results (H1 = A). */
export const HIDE_RESULTS_STORAGE_KEY = "chartemis.grade.hideResults";
/** Neutral Phase 1 gate message when outcome-scoped rules await reveal. */
export const HIDE_RESULTS_REVEAL_PROBLEM = "Reveal the result to grade result-dependent rules.";

/** Reads the Hide results flag from a Cookie header or `document.cookie` string. */
export function parseHideResultsCookie(cookieString: string | null | undefined): boolean {
  if (!cookieString) return false;
  for (const part of cookieString.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${HIDE_RESULTS_COOKIE}=`)) continue;
    return trimmed.slice(HIDE_RESULTS_COOKIE.length + 1) === "1";
  }
  return false;
}

/** Reads the Hide results preference in the browser (cookie authoritative, localStorage mirror fallback). */
export function readHideResultsPreference(serverValue?: boolean): boolean {
  if (typeof document === "undefined") return serverValue ?? false;
  const cookie = document.cookie ?? "";
  if (cookie.split(";").some((part) => part.trim().startsWith(`${HIDE_RESULTS_COOKIE}=`))) {
    return parseHideResultsCookie(cookie);
  }
  // A live session has an authoritative SSR default. Only fixture-only callers need the mirror.
  if (serverValue !== undefined) return serverValue;
  try {
    return window.localStorage.getItem(HIDE_RESULTS_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Persists the Hide results preference to cookie (authoritative) + localStorage (mirror). */
export function writeHideResultsPreference(on: boolean): void {
  const value = on ? "1" : "0";
  if (typeof document !== "undefined") {
    document.cookie = `${HIDE_RESULTS_COOKIE}=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(HIDE_RESULTS_STORAGE_KEY, value);
  } catch {
    // Storage can be unavailable in private windows; the cookie remains authoritative.
  }
}

/** True when a rule depends on the trade outcome (`winner` / `loser` / `breakeven`). */
export const isOutcomeScopedRule = (rule: Pick<ModelRule, "kind" | "appliesTo">): boolean =>
  rule.kind !== "info" && rule.appliesTo !== "always";

/** All active outcome-scoped rules in the model, independent of the trade's outcome. */
export function outcomeScopedRulesIn(model: TradingModel | null): ModelRule[] {
  if (!model) return [];
  return activeGroups(model)
    .flatMap((g) => g.rules)
    .filter(isOutcomeScopedRule);
}

/** Whether the model defines any active outcome-scoped rules (`appliesTo !== "always"`). */
export const hasOutcomeScopedRules = (model: TradingModel | null): boolean => outcomeScopedRulesIn(model).length > 0;

/** Fixed count of active outcome-scoped rules in one section, never filtered by trade outcome. */
export const outcomeScopedCountInGroup = (rules: readonly ModelRule[]): number =>
  rules.filter((r) => !r.archived && isOutcomeScopedRule(r)).length;

/** Outcome-scoped rules that actually match this trade's outcome after Reveal. */
export function matchingOutcomeScopedRules(model: TradingModel | null, outcome: Outcome | null, results: RuleResults): ModelRule[] {
  if (!model || !outcome) return [];
  return activeGroups(model)
    .flatMap((g) => g.rules)
    .filter((r) => isOutcomeScopedRule(r) && gradable(r, outcome, results));
}

/** Filters a model down to `appliesTo === "always"` and `info` rules only (Phase 1 projection). */
export function alwaysOnlyModel(model: TradingModel): TradingModel {
  return {
    ...model,
    groups: model.groups.map((g) => ({
      ...g,
      rules: g.rules.filter((r) => !isOutcomeScopedRule(r)),
    })),
  };
}

export interface HiddenGradeProjection {
  readonly hiddenActive: boolean;
  readonly hasOutcomeRules: boolean;
  /** True when all Phase 1 work is complete and outcome-scoped rules are the sole remaining gate. */
  readonly needsRevealToFinish: boolean;
  readonly score: GradeScore | null;
  readonly scoreSoFar: boolean;
  readonly verdict: Verdict;
  readonly aPlus: boolean;
  readonly letter: LetterGrade | null;
  readonly autoTags: readonly { readonly id: string; readonly rule: string }[];
  readonly tagIds: readonly string[];
  readonly problems: readonly string[];
  /** Visible/navigable rules per active group (aligned with `activeGroups(view.model)`). */
  readonly visibleRulesByGroup: readonly (readonly ModelRule[])[];
  /** Fixed count of outcome-scoped rules held back per active group while hidden. */
  readonly deferredCountsByGroup: readonly number[];
}

/**
 * Pure presentation projection for `GradePanel` while results-hidden mode is active.
 * Never mutates canonical `GradeView`, `GradeDraft`, or `GradeSnapshot`.
 */
export function projectHiddenGrade(view: GradeView, draft: GradeDraft, src: GradingSource, hiddenActive: boolean): HiddenGradeProjection {
  const model = view.model;
  const groups = model ? activeGroups(model) : [];
  const hasOutcomeRules = hasOutcomeScopedRules(model);

  if (!hiddenActive) {
    return {
      hiddenActive: false,
      hasOutcomeRules,
      needsRevealToFinish: false,
      score: view.score,
      scoreSoFar: view.outcome === null && (view.score?.total ?? 0) > 0,
      verdict: view.verdict,
      aPlus: view.aPlus,
      letter: view.letter,
      autoTags: view.autoTags,
      tagIds: view.tagIds,
      problems: view.problems,
      visibleRulesByGroup: groups.map((g) => keyableRules(g.rules, view.outcome, draft.results)),
      deferredCountsByGroup: groups.map(() => 0),
    };
  }

  const phase1Model = model ? alwaysOnlyModel(model) : null;
  const visibleRulesByGroup = groups.map((g) =>
    keyableRules(
      g.rules.filter((r) => !isOutcomeScopedRule(r)),
      null,
      draft.results,
    ),
  );
  const deferredCountsByGroup = groups.map((g) => outcomeScopedCountInGroup(g.rules));

  // Every rule in `phase1Model` is `always` or `info`, so the outcome argument cannot leak anything.
  const score = phase1Model ? gradeScore(phase1Model, draft.results, "winner") : null;
  const scoreSoFar = (view.outcome === null || hasOutcomeRules) && (score?.total ?? 0) > 0;

  const verdict: Verdict = draft.discretionary
    ? "discretionary"
    : !phase1Model
      ? "open"
      : hasOutcomeRules
        ? view.overCap || (score?.hardMisses.length ?? 0) > 0
          ? "rule-break"
          : "open"
        : view.outcome === null
          ? (score?.hardMisses.length ?? 0) > 0
            ? "rule-break"
            : "open"
          : verdictOf({ model: phase1Model, results: draft.results, outcome: view.outcome, discretionary: false, overRiskCap: view.overCap });

  const aPlus = hasOutcomeRules ? false : view.aPlus;
  const letter: LetterGrade | null = verdict === "rule-break" ? "X" : hasOutcomeRules ? null : view.letter;

  // Suppress auto-added Mistakes tags triggered by outcome-scoped rules while hidden.
  const live = new Set(src.library.filter((c) => !c.archived).flatMap((c) => c.tags.filter((x) => !x.archived).map((x) => x.id)));
  const alwaysRuleTagIds = (phase1Model ? missedRuleTags(phase1Model, draft.results, "winner") : []).filter((id) => live.has(id));
  const ruleOf = (mistakeTag: string) =>
    phase1Model?.groups.flatMap((g) => g.rules).find((x) => x.mistakeTagId === mistakeTag && draft.results[x.id] === "missed")?.text ?? "";
  const capTagId = src.capMistakeTagId;
  const capTagWanted = view.overCap && capTagId !== null && !alwaysRuleTagIds.includes(capTagId);
  const capTagInScope = capTagWanted && tagsForTrade(src.library, model?.id ?? null).some((c) => c.tags.some((t) => t.id === capTagId));
  const autoTags = [
    ...alwaysRuleTagIds.map((id) => ({ id, rule: ruleOf(id) })),
    ...(capTagInScope ? [{ id: capTagId!, rule: RISK_CAP_TAG_SOURCE }] : []),
  ];
  const tagIds = [...new Set([...draft.tagIds, ...autoTags.map((a) => a.id)])];

  const phase1Problems: string[] = [];
  if (!model && !draft.discretionary) phase1Problems.push("Pick a model, or turn on Discretionary.");
  if (view.outcome === null) phase1Problems.push(hasOutcomeRules ? NO_OUTCOME_SCOPED : NO_OUTCOME);
  if (phase1Model) {
    phase1Problems.push(
      ...saveProblems({
        model: phase1Model,
        results: draft.results,
        reasons: draft.reasons,
        outcome: "winner",
        tagProblems: checkTags(src.library, phase1Model.id, tagIds),
      }),
    );
  } else if (draft.discretionary) {
    phase1Problems.push(...checkTags(src.library, null, tagIds));
  }

  const needsRevealToFinish = hasOutcomeRules && phase1Problems.length === 0;
  const problems = hasOutcomeRules ? [...phase1Problems, HIDE_RESULTS_REVEAL_PROBLEM] : phase1Problems;

  return {
    hiddenActive: true,
    hasOutcomeRules,
    needsRevealToFinish,
    score,
    scoreSoFar,
    verdict,
    aPlus,
    letter,
    autoTags,
    tagIds,
    problems,
    visibleRulesByGroup,
    deferredCountsByGroup,
  };
}
