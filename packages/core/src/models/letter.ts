/**
 * The trade's letter grade (Ikram, 10 Dec 2026): A+, A, B, or ✕ for a rule break. Worked out from
 * what a grade already stores (verdict, A+, sections or rules passed, pass mark, hard misses, risk
 * cap), so every saved grade gets a letter and none changes (CLAUDE.md non-negotiable 3):
 * - ✕: a rule break (a hard rule missed, below the pass mark, or risk over the cap);
 * - A+: the saved A+ (every section met, risk checked and within the cap, no data flag);
 * - A: every applicable section (or rule) met, short of A+;
 * - B: at or above the pass mark, not every section met.
 * A discretionary trade (Q101) keeps its "Discretionary" verdict; its letter shows how its rules
 * went (never A+), with a mark beside it on screen.
 */
import { meetsPassMark } from "./grade";

export type LetterGrade = "A+" | "A" | "B" | "X";

export interface LetterInput {
  readonly verdict: "ok" | "rule-break" | "discretionary";
  readonly aPlus: boolean;
  readonly passed: number;
  readonly total: number;
  /** The model's pass mark as graded, a fraction (0.8 = 4 of 5); null = none. */
  readonly passMark: number | null;
  /** A hard rule was missed (only read on a discretionary trade; the verdict already says it). */
  readonly hardMiss: boolean;
  readonly overRiskCap: boolean;
}

export function letterGrade(g: LetterInput): LetterGrade {
  if (g.verdict === "rule-break") return "X";
  if (g.verdict === "discretionary") {
    if (g.hardMiss || g.overRiskCap || !meetsPassMark(g, g.passMark)) return "X";
    return g.total > 0 && g.passed === g.total ? "A" : "B";
  }
  if (g.aPlus) return "A+";
  return g.total > 0 && g.passed === g.total ? "A" : "B";
}

export const LETTER_ORDER: readonly LetterGrade[] = ["A+", "A", "B", "X"];

/** How a letter is shown, and what it says to a screen reader. */
export const LETTER_LABELS: Readonly<Record<LetterGrade, { readonly short: string; readonly text: string }>> = {
  "A+": { short: "A+", text: "Grade A+" },
  A: { short: "A", text: "Grade A" },
  B: { short: "B", text: "Grade B" },
  X: { short: "✕", text: "Rule break" },
};
