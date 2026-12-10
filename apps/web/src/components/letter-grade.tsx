import { LETTER_LABELS, LETTER_ORDER, type LetterGrade } from "@chartemis/core";
import { APlusLaurel } from "@/components/a-plus-laurel";
import { cn } from "@/lib/utils";

/**
 * A trade's letter grade (Ikram, 10 Dec 2026): A+, A, B, or ✕ for a rule break. Kept quiet (Ikram,
 * 10 Dec 2026): plain semibold text with no pill; only ✕ takes a colour (crimson, rule breaks).
 * A+ keeps the laurel beside it as its one achievement mark. A discretionary trade gets a small "Disc." beside its letter (Q101).
 */
const TONE: Record<LetterGrade, string> = {
  "A+": "text-foreground",
  A: "text-foreground",
  B: "text-muted-foreground",
  X: "text-crimson",
};

export function LetterBadge({
  letter,
  discretionary = false,
  size = "md",
  celebrateId,
  detail,
  className,
}: {
  letter: LetterGrade;
  /** Added to the spoken label, e.g. "hard rule missed". */
  detail?: string;
  discretionary?: boolean;
  size?: "sm" | "md" | "lg";
  celebrateId?: string;
  className?: string;
}) {
  const label = `${LETTER_LABELS[letter].text}${detail ? `: ${detail}` : ""}${discretionary ? ", discretionary" : ""}`;
  const box = size === "lg" ? "text-lg" : size === "sm" ? "text-xs" : "text-sm";
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)} data-letter={letter}>
      <span role="img" aria-label={label} title={label} className={cn("inline-flex items-center font-semibold tabular-nums leading-none", box, TONE[letter])}>
        <span aria-hidden>{LETTER_LABELS[letter].short}</span>
      </span>
      {letter === "A+" ? <APlusLaurel size={size === "lg" ? 20 : 16} celebrateId={celebrateId} /> : null}
      {discretionary ? <span className="type-label text-muted-foreground" aria-hidden>Disc.</span> : null}
    </span>
  );
}

/**
 * A set's graded trades by letter as one quiet line, "7 A+ · 2 B · 2 ✕" (Ikram, 10 Dec 2026):
 * letters with no trades are left out, only ✕ takes a colour. "—" when nothing is graded.
 */
export function LetterCounts({ counts, label, className }: { counts: Readonly<Record<LetterGrade, number>>; label: string; className?: string }) {
  const shown = LETTER_ORDER.filter((l) => counts[l] > 0);
  if (!shown.length) return <span className={className}>—</span>;
  return (
    <span className={cn("tabular-nums", className)}>
      <span className="sr-only">{label}: </span>
      {shown.map((l, i) => (
        <span key={l} data-letter={l}>
          {i > 0 ? <span aria-hidden> · </span> : null}
          {counts[l]} <span className={cn("font-semibold", l === "X" ? "text-crimson" : l === "B" ? "text-muted-foreground" : "text-foreground")}>{LETTER_LABELS[l].short}</span>
          <span className="sr-only"> ({LETTER_LABELS[l].text})</span>
        </span>
      ))}
    </span>
  );
}
