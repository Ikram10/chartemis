import { VERDICT_LABELS, type LetterGrade, type Verdict } from "@chartemis/core";

type Score = { readonly passed: number; readonly total: number };

/** The verdict decides whether the model passed. Only a positive, full score means every rule was kept. */
export function verdictLabel(verdict: Verdict, score?: Score | null): string {
  if (verdict !== "ok") return VERDICT_LABELS[verdict];
  return score && score.total > 0 && score.passed === score.total ? "All rules kept" : "Passed model";
}

/** Compact marks can omit the score when the caller already shows it beside the mark. */
export function gradeMarkLabel(letter: LetterGrade | null, score?: Score | null): string {
  const fraction = score && score.total > 0 ? `${score.passed}/${score.total}` : null;
  if (!letter) return fraction ?? "";
  if (letter === "X") return fraction ? `Rule break · ${fraction}` : "Rule break";
  // A scoreless laurel describes the saved award only. The adjacent score carries the verdict.
  if (!score) return letter === "A+" ? "A+" : letter === "A" ? "All rules kept" : "Passed model";
  const verdict = verdictLabel("ok", score);
  return [verdict, fraction, letter === "A+" ? "A+" : null].filter(Boolean).join(" · ");
}
