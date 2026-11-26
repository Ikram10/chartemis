import type { GradeScore, Verdict } from "@chartemis/core";
import { cn } from "@/lib/utils";

/**
 * The live score while grading (3R-iii): passed of total as a ring, in the shared chart style
 * (`ProfitRing`). Neutral until the grade is complete; crimson only for a rule break (Q19), laurel
 * when everything is met. The figure beside it says the same in words, so colour is never alone.
 */
export function ScoreRing({ score, verdict, className }: { score: GradeScore | null; verdict: Verdict; className?: string }) {
  const r = 20;
  const length = 2 * Math.PI * r;
  const share = score && score.total > 0 ? score.passed / score.total : 0;
  const stroke =
    verdict === "rule-break" ? "var(--color-crimson)" : verdict === "ok" && score && score.passed === score.total ? "var(--color-laurel)" : "var(--color-muted-foreground)";
  return (
    <svg viewBox="0 0 56 56" className={cn("size-14 shrink-0 -rotate-90", className)} aria-hidden>
      <circle cx="28" cy="28" r={r} fill="none" stroke="var(--color-raised)" strokeWidth={6} />
      {share > 0 ? <circle cx="28" cy="28" r={r} fill="none" stroke={stroke} strokeWidth={6} strokeLinecap="round" strokeDasharray={`${share * length} ${length}`} /> : null}
    </svg>
  );
}

/** "4 of 5 sections" or "12 of 14 rules", the words beside the ring. */
export function scoreText(score: GradeScore | null): string {
  if (!score || score.total === 0) return "Nothing graded yet";
  return `${score.passed} of ${score.total} ${score.basis === "sections" ? (score.total === 1 ? "section" : "sections") : score.total === 1 ? "rule" : "rules"}`;
}
