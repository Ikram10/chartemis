import { LETTER_LABELS, LETTER_ORDER, type LetterGrade } from "@chartemis/core";
import { APlusLaurel } from "@/components/a-plus-laurel";
import { cn } from "@/lib/utils";

/**
 * A trade's letter grade (Ikram, 10 Dec 2026): A+, A, B, or ✕ for a rule break. Kept quiet (Ikram,
 * 10 Dec 2026): plain semibold text with no pill; only ✕ takes a colour (crimson, rule breaks).
 * A+ keeps the laurel beside it as its one achievement mark. A discretionary trade is graded but has
 * no letter (Ikram, 10 Dec 2026): it shows the Discretionary tag in its place.
 */
const TONE: Record<LetterGrade, string> = {
  "A+": "text-foreground",
  A: "text-foreground",
  B: "text-muted-foreground",
  X: "text-crimson",
};

/** In place of a letter on a discretionary trade: graded, but no letter (Ikram, 10 Dec 2026). */
export function DiscretionaryTag({ detail, className }: { detail?: string; className?: string }) {
  const label = `Discretionary, no letter${detail ? `: ${detail}` : ""}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn("type-micro inline-flex h-5 items-center rounded-[6px] border border-(--control-border) px-1.5 leading-none text-muted-foreground", className)}
    >
      <span aria-hidden>Disc.</span>
    </span>
  );
}

export function LetterBadge({
  letter,
  discretionary = false,
  size = "md",
  celebrateId,
  detail,
  className,
}: {
  /** null with `discretionary`: the Discretionary tag; null otherwise: nothing. */
  letter: LetterGrade | null;
  /** Added to the spoken label, e.g. "hard rule missed". */
  detail?: string;
  discretionary?: boolean;
  size?: "sm" | "md" | "lg";
  celebrateId?: string;
  className?: string;
}) {
  if (discretionary || letter === null) return discretionary ? <DiscretionaryTag detail={detail} className={className} /> : null;
  const label = `${LETTER_LABELS[letter].text}${detail ? `: ${detail}` : ""}`;
  const box = size === "lg" ? "text-lg" : size === "sm" ? "text-xs" : "text-sm";
  return (
    <span className={cn("inline-flex items-center gap-1", className)} data-letter={letter}>
      <span role="img" aria-label={label} title={label} className={cn("inline-flex min-w-[2ch] items-center font-semibold tabular-nums leading-none", box, TONE[letter])}>
        <span aria-hidden>{LETTER_LABELS[letter].short}</span>
      </span>
      {letter === "A+" ? <APlusLaurel size={size === "lg" ? 20 : 16} celebrateId={celebrateId} /> : null}
    </span>
  );
}

/** Spoken and copied text of a set of letters, "7 A+, 2 B, 2 rule breaks". */
function countsText(counts: Readonly<Record<LetterGrade, number>>, shown: readonly LetterGrade[]): string {
  return shown.map((l) => (l === "X" ? `${counts[l]} rule ${counts[l] === 1 ? "break" : "breaks"}` : `${counts[l]} ${l}`)).join(", ");
}

/**
 * A set's graded trades by letter as one quiet line, "7 A+ · 2 B · 2 ✕" (Ikram, 10 Dec 2026), for
 * tables. Letters with no trades are left out, only ✕ takes a colour. The line is read out as one
 * label and copies as it reads. "—" when nothing is graded.
 */
export function LetterCounts({ counts, label, className }: { counts: Readonly<Record<LetterGrade, number>>; label: string; className?: string }) {
  const shown = LETTER_ORDER.filter((l) => counts[l] > 0);
  if (!shown.length) return <span className={className}>—</span>;
  return (
    <span role="img" aria-label={`${label}: ${countsText(counts, shown)}`} className={cn("tabular-nums", className)}>
      {shown.map((l, i) => (
        <span key={l} data-letter={l} aria-hidden>
          {i > 0 ? " · " : null}
          {counts[l]} <span className={cn("font-semibold", TONE[l])}>{LETTER_LABELS[l].short}</span>
        </span>
      ))}
    </span>
  );
}

const MIX_FILL: Record<LetterGrade, string> = {
  "A+": "bg-foreground",
  A: "bg-foreground/55",
  B: "bg-muted-foreground/40",
  X: "bg-crimson",
};

/**
 * The period's grade mix on the Scores card (Ikram, 10 Dec 2026): one bar split by letter, built like
 * the W/BE/L split, with every letter's count beneath in a fixed place (a letter with none is faded,
 * so nothing moves between periods). Discretionary trades have no letter and are counted apart.
 */
export function GradeMix({ counts, discretionary = 0, label, className }: { counts: Readonly<Record<LetterGrade, number>>; discretionary?: number; label: string; className?: string }) {
  const total = LETTER_ORDER.reduce((n, l) => n + counts[l], 0);
  const shown = LETTER_ORDER.filter((l) => counts[l] > 0);
  const spoken = `${label}: ${total ? countsText(counts, shown) : "none"}${discretionary ? `; ${discretionary} discretionary, no letter` : ""}`;
  return (
    <figure role="img" aria-label={spoken} className={cn("flex w-full flex-col gap-2", className)} data-grade-mix>
      <div className="flex items-baseline justify-between gap-3" aria-hidden>
        <span className="type-label text-muted-foreground">{label}</span>
        {discretionary ? <span className="type-micro text-muted-foreground">+ {discretionary} discretionary, not scored</span> : null}
      </div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-[3px] bg-raised" aria-hidden>
        {total > 0 ? shown.map((l) => <span key={l} className={MIX_FILL[l]} style={{ flexGrow: counts[l], flexBasis: 0, minWidth: 3 }} />) : null}
      </div>
      <figcaption className="grid grid-cols-4" aria-hidden>
        {LETTER_ORDER.map((l) => (
          <span key={l} data-letter={l} className={cn("flex items-baseline gap-1.5 tabular-nums", counts[l] === 0 && "opacity-40")}>
            <span className={cn("type-label font-semibold", TONE[l])}>{LETTER_LABELS[l].short}</span>
            <span className="type-label text-foreground">{counts[l]}</span>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
