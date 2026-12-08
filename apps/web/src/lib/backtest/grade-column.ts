import { EXIT_REASON_WORDS } from "./exit-words";
import type { BacktestTrade } from "./figures";

/** The stored grade in a few words (audit, Ikram 7 Dec 2026): the score and the saved verdict, never decided again. */
export function gradeText(t: BacktestTrade): { text: string; tone?: string; toGrade?: boolean } {
  const s = t.snapshot;
  if (!s) return { text: "To grade", tone: "text-warn", toGrade: true };
  if (s.discretionary) return { text: "Discretionary" };
  const score = `${s.score.passed} of ${s.score.total} ${s.score.basis === "sections" ? "sections" : "rules"}`;
  if (s.verdict === "rule-break") return { text: `${score} · Rule break`, tone: "text-crimson" };
  if (s.verdict === "open") return { text: `${score} · Not fully graded`, tone: "text-muted-foreground" };
  return { text: `${score} · Within the rules` };
}

/** The exit column: how the last exit happened; "typed" when you typed the price (0032), "not recorded" when it wasn't (imports, older trades). */
export const exitText = (t: Pick<BacktestTrade, "exitReason">): string => (t.exitReason ? EXIT_REASON_WORDS[t.exitReason] : "not recorded");
