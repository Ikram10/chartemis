import { PROCESS_OUTCOME_LABELS, type LetterGrade, type ProcessOutcome } from "@chartemis/core";
import { AlertTriangle } from "lucide-react";
import { APlusLaurel } from "@/components/a-plus-laurel";
import { formatR } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * How a graded trade is marked (Ikram, 11 Dec 2026): no letters. The grade is the rules kept,
 * "9/10" (or "5/5" sections), shown by its caller or here with `score`; a rule break adds a crimson
 * ✕, a textbook trade keeps the A+ laurel. The trade's result is read beside it as process vs
 * outcome (`OutcomeChip`), never blended into the grade. A discretionary trade is graded but shows
 * the Discretionary tag instead.
 */

/** In place of the mark on a discretionary trade: graded, but against no model's full rules. */
export function DiscretionaryTag({ detail, className }: { detail?: string; className?: string }) {
  const label = `Discretionary${detail ? `: ${detail}` : ""}`;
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

const SPOKEN: Record<LetterGrade, string> = { "A+": "Within the rules, A+", A: "Within the rules", B: "Within the rules", X: "Rule break" };

export function GradeMark({
  letter,
  score,
  discretionary = false,
  size = "md",
  celebrateId,
  detail,
  className,
}: {
  /** The stored grade's class: ✕ marks a rule break, A+ the laurel; null with `discretionary`: the tag; null otherwise: the score only. */
  letter: LetterGrade | null;
  /** Rules (or sections) kept of those that applied, shown as "9/10"; leave out where the caller shows it. */
  score?: { readonly passed: number; readonly total: number } | null;
  /** Added to the spoken label, e.g. "hard rule missed". */
  detail?: string;
  discretionary?: boolean;
  size?: "sm" | "md" | "lg";
  celebrateId?: string;
  className?: string;
}) {
  if (discretionary) return <DiscretionaryTag detail={detail} className={className} />;
  const text = size === "lg" ? "text-lg" : size === "sm" ? "text-xs" : "text-sm";
  const kept = score && score.total ? `${score.passed}/${score.total}` : null;
  if (letter === null && !kept) return null;
  const label = [kept ? `${kept} kept` : null, letter ? SPOKEN[letter] : null, detail].filter(Boolean).join(", ");
  return (
    <span className={cn("inline-flex items-center gap-1", className)} data-mark={letter ?? undefined}>
      <span role="img" aria-label={label} title={label} className={cn("inline-flex items-center gap-1 font-semibold tabular-nums leading-none", text)}>
        {letter === "X" ? (
          <span aria-hidden className="text-crimson">
            ✕
          </span>
        ) : null}
        {kept ? (
          <span aria-hidden className={letter === "X" ? "text-crimson" : "text-foreground"}>
            {kept}
          </span>
        ) : null}
      </span>
      {letter === "A+" ? <APlusLaurel size={size === "lg" ? 20 : 16} celebrateId={celebrateId} /> : null}
    </span>
  );
}

/** The trade's process-vs-outcome result as a quiet chip; a lucky win carries the ochre ⚠ (a warning, foreground text). */
export function OutcomeChip({ outcome, className }: { outcome: ProcessOutcome; className?: string }) {
  const o = PROCESS_OUTCOME_LABELS[outcome];
  return (
    <span
      title={o.description}
      data-outcome={outcome}
      className={cn("type-label inline-flex h-6 items-center gap-1 rounded-[6px] border border-(--control-border) px-2 text-foreground", className)}
    >
      {outcome === "lucky-win" ? <AlertTriangle aria-hidden strokeWidth={1.5} className="size-3.5 text-ochre" /> : null}
      {o.label}
    </span>
  );
}

export interface OutcomeCell {
  readonly trades: number;
  /** Summed net R of the cell's trades; null with none. */
  readonly netR: number | null;
}

/**
 * The period's graded trades as process vs outcome on the Scores card (Ikram, 11 Dec 2026): one
 * figure, the share within the rules, then a 2×2 of kept / broke rules by win / loss with each
 * cell's count and net R. Breakevens are one line beneath; discretionary trades are counted apart.
 */
export function ProcessMix({
  cells,
  discretionary = 0,
  label = "Process vs outcome",
  className,
}: {
  cells: Readonly<Record<ProcessOutcome, OutcomeCell>>;
  discretionary?: number;
  label?: string;
  className?: string;
}) {
  const keptN = cells["earned-win"].trades + cells["good-loss"].trades + cells["kept-breakeven"].trades;
  const brokeN = cells["lucky-win"].trades + cells["earned-loss"].trades + cells["broke-breakeven"].trades;
  const total = keptN + brokeN;
  const pct = total ? Math.round((keptN / total) * 100) : null;
  const be = cells["kept-breakeven"].trades + cells["broke-breakeven"].trades;
  const r = (v: number | null) => (v === null ? "—" : formatR(v));
  const cell = (o: ProcessOutcome) => {
    const c = cells[o];
    const tone = !c.trades ? "text-muted-foreground" : undefined;
    return (
      <div key={o} data-outcome={o} className="flex flex-col gap-0.5 rounded-md bg-raised px-2.5 py-2">
        <span className="type-micro inline-flex items-center gap-1 text-muted-foreground">
          {o === "lucky-win" && c.trades ? <AlertTriangle aria-hidden strokeWidth={1.5} className="size-3 text-ochre" /> : null}
          {PROCESS_OUTCOME_LABELS[o].label}
        </span>
        <span className={cn("type-label tabular-nums", tone)}>
          <span className="font-semibold">{c.trades}</span>
          {c.trades ? <span className="text-muted-foreground"> · {r(c.netR)}</span> : null}
        </span>
      </div>
    );
  };
  const spoken = [
    `${label}: ${pct === null ? "nothing graded" : `${pct}% within the rules, of ${total}`}`,
    ...(["earned-win", "good-loss", "lucky-win", "earned-loss"] as const).map((o) => `${PROCESS_OUTCOME_LABELS[o].label} ${cells[o].trades}${cells[o].trades ? `, ${r(cells[o].netR)}` : ""}`),
    be ? `${be} breakeven` : null,
    discretionary ? `${discretionary} discretionary, apart` : null,
  ]
    .filter(Boolean)
    .join("; ");
  return (
    <figure role="img" aria-label={spoken} className={cn("flex w-full flex-col gap-2", className)} data-process-mix>
      <div className="flex items-baseline justify-between gap-3" aria-hidden>
        <span className="type-label text-muted-foreground">{label}</span>
        {discretionary ? <span className="type-micro text-muted-foreground">+ {discretionary} discretionary, apart</span> : null}
      </div>
      <div className="flex items-baseline gap-2" aria-hidden>
        <span className="type-figure text-foreground" data-within>
          {pct === null ? "—" : `${pct}%`}
        </span>
        <span className="type-label text-muted-foreground">within the rules{total ? ` · of ${total}` : ""}</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5" aria-hidden>
        {cell("earned-win")}
        {cell("good-loss")}
        {cell("lucky-win")}
        {cell("earned-loss")}
      </div>
      {be ? (
        <figcaption className="type-micro tabular-nums text-muted-foreground" aria-hidden>
          {be} breakeven · {cells["kept-breakeven"].trades} kept, {cells["broke-breakeven"].trades} broke rules
        </figcaption>
      ) : null}
    </figure>
  );
}
