import type { LetterGrade } from "@chartemis/core";
import { verdictLabel } from "@/lib/grading/labels";
import { letterOfSnapshot } from "@/lib/grading/view";
import { EXIT_REASON_WORDS } from "./exit-words";
import type { BacktestTrade } from "./figures";

export type GradeMark = "to-grade" | "a-plus" | "within" | "rule-break" | "open" | "discretionary";

/**
 * The stored grade in a few words (audit, Ikram 7 Dec 2026): the score and the saved verdict, never
 * decided again. `mark` and `short` are the session list's compact mark (audit P2-6); `text` is the
 * full line, kept for screen readers and the tooltip. A+ is the review's saved flag (P2-4).
 */
export function gradeText(t: Pick<BacktestTrade, "snapshot" | "aPlus"> & { readonly r?: number | null }): { text: string; short: string; mark: GradeMark; tone?: string; toGrade?: boolean; letter?: LetterGrade | null; score?: { readonly passed: number; readonly total: number }; discretionary?: boolean } {
  const s = t.snapshot;
  if (!s) return { text: "To grade", short: "To grade", mark: "to-grade", tone: "text-warn", toGrade: true };
  const letter = letterOfSnapshot(s, !!t.aPlus, t.r === null);
  if (s.discretionary) return { text: "Discretionary", short: "Discretionary", mark: "discretionary", letter, discretionary: true };
  const score = `${s.score.passed} of ${s.score.total} ${s.score.basis === "sections" ? "sections" : "rules"}`;
  const kept = { passed: s.score.passed, total: s.score.total };
  if (s.verdict === "rule-break") return { text: `${score} · Rule break`, short: "Rule break", mark: "rule-break", tone: "text-crimson", letter, score: kept };
  if (s.verdict === "open") return { text: `${score} · Not fully graded`, short: "Not fully graded", mark: "open", tone: "text-muted-foreground" };
  const label = verdictLabel(s.verdict, kept);
  if (t.aPlus) return { text: `${score} · ${label} · A+`, short: "A+", mark: "a-plus", letter, score: kept };
  return { text: `${score} · ${label}`, short: label, mark: "within", letter, score: kept };
}

/** The exit column: how the last exit happened; "typed" when you typed the price (0032), "not recorded" when it wasn't (imports, older trades). */
export const exitText = (t: Pick<BacktestTrade, "exitReason">): string => (t.exitReason ? EXIT_REASON_WORDS[t.exitReason] : "not recorded");
