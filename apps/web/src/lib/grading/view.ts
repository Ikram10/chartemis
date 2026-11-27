/**
 * A stored grade as the screens draw it (4C-ii), from its snapshot only: never from the model as it
 * is now (CLAUDE.md non-negotiable 3). Pure, so it is tested and shared by every view.
 */
import { isOverRiskCap, type GradeSnapshot, type RuleKind, type RuleResult } from "@chartemis/core";
import type { StarGrade } from "@/components/star-rating";
import { sectionIn } from "./figures";

const NUMERALS = ["I", "II", "III", "IV", "V"];

export interface ViewRule {
  readonly id: string;
  readonly text: string;
  readonly kind: RuleKind;
  readonly result: RuleResult | "undecided";
  readonly reason: string | null;
}

export interface GradeView {
  /** One per graded section that applied (a section no rule applied to counts in no score). */
  readonly grades: readonly StarGrade[];
  readonly sectionCount: number;
  readonly passMark: number | null;
  readonly automaticFail: boolean;
  readonly overRiskCap: boolean;
  readonly discretionary: boolean;
  /** The graded sections with their rules, then the hard rules, as graded. */
  readonly sections: readonly { readonly id: string; readonly title: string; readonly numeral: string | null; readonly rules: readonly ViewRule[] }[];
  readonly hardRules: readonly ViewRule[];
  readonly modelName: string;
  /** As saved (non-negotiable 2: the screens never re-decide a stored verdict). */
  readonly stored: { readonly verdict: "ok" | "rule-break" | "discretionary"; readonly aPlus: boolean; readonly basis: "sections" | "rules"; readonly passed: number; readonly total: number };
}

const ruleOf = (r: GradeSnapshot["groups"][number]["rules"][number]): ViewRule => ({ id: r.id, text: r.text, kind: r.kind, result: r.result, reason: r.reason ?? null });

export function gradeView(s: GradeSnapshot, saved?: { readonly verdict: "ok" | "rule-break" | "discretionary"; readonly aPlus: boolean }): GradeView {
  const graded = s.groups.filter((g) => g.graded);
  const numerals = graded.length === 5;
  const grades: StarGrade[] = [];
  graded.forEach((g, i) => {
    const status = sectionIn(s, g.id);
    if (status !== "passed" && status !== "failed") return;
    const missed = g.rules.find((r) => r.result === "missed" && r.reason);
    grades.push({ star: i + 1, title: g.title, numeral: numerals ? NUMERALS[i]! : null, passed: status === "passed", ...(missed?.reason ? { reason: missed.reason } : {}) });
  });
  const hardRules = s.groups.flatMap((g) => g.rules.filter((r) => r.kind === "hard").map(ruleOf));
  return {
    grades,
    sectionCount: graded.length,
    passMark: s.model.passMark,
    automaticFail: hardRules.some((r) => r.result === "missed"),
    // Core's check, with its tolerance: exactly on the cap is within it (Q120).
    overRiskCap: isOverRiskCap(s.riskPct, s.riskCapPct),
    discretionary: s.discretionary,
    sections: graded.map((g, i) => ({ id: g.id, title: g.title, numeral: numerals ? NUMERALS[i]! : null, rules: g.rules.map(ruleOf) })),
    hardRules,
    modelName: s.model.name,
    stored: {
      verdict: saved?.verdict ?? (s.verdict === "open" ? "ok" : s.verdict),
      aPlus: saved?.aPlus ?? false,
      basis: s.score.basis,
      passed: s.score.passed,
      total: s.score.total,
    },
  };
}

/** What a table row or a week card needs: the section grades and the flags, never the rules. */
export type RatingView = Pick<GradeView, "grades" | "passMark" | "sectionCount" | "automaticFail" | "discretionary" | "overRiskCap" | "stored"> & {
  /** Q80: no usable R, or a stored MAE / MFE that breaks Q6 (worked out on the server). */
  readonly dataFlag: boolean;
};

export const ratingOf = (v: GradeView, dataFlag = false): RatingView => ({
  stored: v.stored,
  dataFlag,
  grades: v.grades,
  passMark: v.passMark,
  sectionCount: v.sectionCount,
  automaticFail: v.automaticFail,
  discretionary: v.discretionary,
  overRiskCap: v.overRiskCap,
});

/**
 * Discipline over rated trades, pooled as `disciplineOf`: sections passed ÷ sections decided, in %
 * (a rating's grades are its decided sections). Null when none was decided.
 */
export function disciplineOfRatings(ratings: readonly (RatingView | null | undefined)[]): { score: number | null; graded: number } {
  // Discretionary trades are shown apart from rule-following ones (Q101).
  const rated = ratings.filter((r): r is RatingView => !!r && !r.discretionary);
  const decided = rated.reduce((n, r) => n + r.grades.length, 0);
  const passed = rated.reduce((n, r) => n + r.grades.filter((g) => g.passed).length, 0);
  return { score: decided ? (passed / decided) * 100 : null, graded: rated.length };
}
