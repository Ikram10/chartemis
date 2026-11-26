/**
 * What a graded trade keeps (Phase 3R, for Phase 4's `trade_reviews.snapshot`): the model's rules
 * exactly as they were graded, each with its result, so later edits never change a past grade
 * (CLAUDE.md non-negotiable 3). Rule ids are stable, so reports still group by rule (Q-D).
 */
import { gradeScore, isOverRiskCap, ruleApplies, verdictOf, type RuleResult, type RuleResults, type Verdict } from "./grade";
import { activeGroups, type AppliesTo, type Outcome, type RuleKind, type TradingModel } from "./types";

export interface GradeSnapshot {
  readonly schema: 1;
  /** ISO instant. */
  readonly gradedAt: string;
  readonly outcome: Outcome;
  readonly discretionary: boolean;
  readonly model: { readonly id: string; readonly name: string; readonly passMark: number | null };
  readonly groups: readonly {
    readonly id: string;
    readonly title: string;
    readonly graded: boolean;
    readonly rules: readonly {
      readonly id: string;
      readonly text: string;
      readonly kind: RuleKind;
      readonly appliesTo: AppliesTo;
      readonly mistakeTag: { readonly id: string; readonly value: string } | null;
      /** "na" for a rule that doesn't apply (Info, another outcome, or marked not applicable). */
      readonly result: RuleResult | "undecided";
      readonly reason?: string;
    }[];
  }[];
  readonly score: { readonly basis: "sections" | "rules"; readonly passed: number; readonly total: number };
  readonly verdict: Verdict;
  /** The risk cap in force for this trade, in % of the balance before it. */
  readonly riskCapPct: number | null;
  /**
   * The trade's risk in % of the balance before it, as it stood when graded (Q121), so the cap check
   * can be audited even after the balance or the instrument's pip settings change. Null when unknown.
   */
  readonly riskPct: number | null;
  /** The trade's net R when graded (Q121). Null for a trade with no R. */
  readonly r: number | null;
}

export interface SnapshotInput {
  readonly model: TradingModel;
  readonly results: RuleResults;
  readonly reasons?: Readonly<Record<string, string>>;
  readonly outcome: Outcome;
  readonly discretionary: boolean;
  readonly gradedAt: string;
  readonly riskCapPct: number | null;
  readonly riskPct: number | null;
  readonly r: number | null;
  /** The value of a Mistakes tag by id, for the snapshot's own record. */
  readonly tagValue: (id: string) => string;
}

export function snapshotOf(input: SnapshotInput): GradeSnapshot {
  const { model, results, outcome } = input;
  const score = gradeScore(model, results, outcome);
  return {
    schema: 1,
    gradedAt: input.gradedAt,
    outcome,
    discretionary: input.discretionary,
    model: { id: model.id, name: model.name, passMark: model.passMark },
    groups: activeGroups(model).map((g) => ({
      id: g.id,
      title: g.title,
      graded: g.graded,
      rules: g.rules.map((r) => {
        const result: RuleResult | "undecided" = !ruleApplies(r, outcome, results) ? "na" : (results[r.id] ?? "undecided");
        // A rule that doesn't apply keeps no reason (one typed before the result changed).
        const reason = result === "na" ? undefined : input.reasons?.[r.id];
        return {
          id: r.id,
          text: r.text,
          kind: r.kind,
          appliesTo: r.appliesTo,
          mistakeTag: r.mistakeTagId ? { id: r.mistakeTagId, value: input.tagValue(r.mistakeTagId) } : null,
          result,
          ...(reason ? { reason } : {}),
        };
      }),
    })),
    score: { basis: score.basis, passed: score.passed, total: score.total },
    verdict: verdictOf({ model, results, outcome, discretionary: input.discretionary, overRiskCap: isOverRiskCap(input.riskPct, input.riskCapPct) }),
    riskCapPct: input.riskCapPct,
    riskPct: input.riskPct,
    r: input.r,
  };
}
