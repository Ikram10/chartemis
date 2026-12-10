import { LETTER_LABELS, type LetterGrade } from "@chartemis/core";
import { APlusLaurel } from "@/components/a-plus-laurel";
import { cn } from "@/lib/utils";

/**
 * A trade's letter grade (Ikram, 10 Dec 2026): A+, A, B, or ✕ for a rule break. Letters are ink on
 * a tint with an edge (never coloured text), so they read in both themes; ✕ is crimson (rule breaks).
 * A+ is an A with the laurel beside it, so the laurel is its one achievement mark. A discretionary trade gets a small "Disc." beside its letter (Q101).
 */
const TONE: Record<LetterGrade, string> = {
  "A+": "border-laurel bg-laurel/15 text-foreground",
  A: "border-laurel bg-laurel/15 text-foreground",
  B: "border-muted-foreground/50 bg-raised text-foreground",
  X: "border-crimson bg-crimson/10 text-crimson",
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
  const box = size === "lg" ? "h-9 min-w-9 px-2 text-lg" : size === "sm" ? "h-5 min-w-5 px-1 text-xs" : "h-6 min-w-6 px-1.5 text-xs";
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)} data-letter={letter}>
      <span role="img" aria-label={label} title={label} className={cn("inline-flex items-center justify-center rounded-md border font-semibold tabular-nums leading-none", box, TONE[letter])}>
        <span aria-hidden>{LETTER_LABELS[letter].short}</span>
      </span>
      {letter === "A+" ? <APlusLaurel size={size === "lg" ? 20 : 16} celebrateId={celebrateId} /> : null}
      {discretionary ? <span className="type-label text-muted-foreground" aria-hidden>Disc.</span> : null}
    </span>
  );
}
