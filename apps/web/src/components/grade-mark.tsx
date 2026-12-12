"use client";

import { PROCESS_OUTCOME_LABELS, type LetterGrade, type ProcessOutcome } from "@chartemis/core";
import { AlertTriangle, Star } from "lucide-react";
import { useId, useRef, type KeyboardEvent, type RefObject } from "react";
import { APlusLaurel } from "@/components/a-plus-laurel";
import { isSmallSample } from "@/components/sample-size";
import { formatR } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * How a graded trade is marked (Ikram, 11–12 Dec 2026):
 * - Objective rules followed: gold A+ laurel on textbook trades, crimson ✕ on rule breaks,
 *   full "Discretionary" chip on discretionary trades, and rules kept ("4/5" or "9/10").
 * - Subjective execution stars (1–5, optional): moonlight filled stars (Ikram, 12 Dec 2026: self-reported information, apart from the laurel) + muted outline empty
 *   stars (never gold). Never alters verdict, laurel, or Discipline.
 * - Fixed-width trailing glyph slot (`w-5`) keeps compact table/list rows vertically aligned across
 *   both themes and 375px mobile.
 */

/** In place of the mark on a discretionary trade: graded, but against no model's full rules. */
export function DiscretionaryTag({ detail, className }: { detail?: string; className?: string }) {
  const label = `Discretionary${detail ? ` · ${detail}` : ""}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn("type-micro inline-flex h-5 items-center rounded-[6px] border border-(--control-border) px-1.5 leading-none text-muted-foreground", className)}
    >
      <span aria-hidden>Discretionary</span>
    </span>
  );
}

/** Read-only 1–5 execution stars in moonlight (never gold). */
export function ExecutionStarsDisplay({
  stars,
  size = "sm",
  showLabel = false,
  className,
}: {
  readonly stars: number;
  readonly size?: "sm" | "md";
  readonly showLabel?: boolean;
  readonly className?: string;
}) {
  const clamped = Math.max(1, Math.min(5, Math.round(stars)));
  const iconCls = size === "md" ? "size-4" : "size-3";
  const label = `${clamped} of 5 stars, your execution rating`;
  return (
    <span role="img" aria-label={label} title={label} className={cn("inline-flex items-center gap-0.5", className)}>
      {Array.from({ length: 5 }, (_, i) => {
        const filled = i < clamped;
        return (
          <Star
            key={i}
            aria-hidden
            strokeWidth={1.5}
            className={cn(iconCls, filled ? "fill-moonlight text-moonlight" : "fill-none text-muted-foreground/45")}
          />
        );
      })}
      {showLabel ? <span className="type-label ml-1.5 text-muted-foreground">(your rating)</span> : null}
    </span>
  );
}

/**
 * Interactive 1–5 execution star radiogroup for the grading panel (12 Dec 2026):
 * - Keyboard: `R` focuses the group (handled by panel), `←`/`→` moves and selects, `1`–`5` selects
 *   directly while focused here, `0`/`Backspace`/`Delete` or clicking the active star clears it,
 *   `Esc` returns to panel root.
 * - Moonlight filled, muted outline empty (never gold).
 */
export function ExecutionStarsPicker({
  value,
  onChange,
  onEscape,
  groupRef,
  disabled = false,
  className,
}: {
  readonly value: number | null;
  readonly onChange: (stars: number | null) => void;
  readonly onEscape?: () => void;
  readonly groupRef?: RefObject<HTMLDivElement | null>;
  readonly disabled?: boolean;
  readonly className?: string;
}) {
  const id = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const activeTab = value ?? 1;

  const pick = (n: number) => {
    onChange(n);
    buttons.current[n - 1]?.focus();
  };

  const clear = () => {
    onChange(null);
    buttons.current[0]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, n: number) => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      pick(Math.min(5, (value ?? 0) + 1));
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      pick(Math.max(1, (value ?? 2) - 1));
    } else if (e.key >= "1" && e.key <= "5") {
      e.preventDefault();
      e.stopPropagation();
      pick(Number(e.key));
    } else if (e.key === "0" || e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      e.stopPropagation();
      clear();
    } else if (e.key === "Home") {
      e.preventDefault();
      pick(1);
    } else if (e.key === "End") {
      e.preventDefault();
      pick(5);
    } else if (e.key === "Escape" && onEscape) {
      e.preventDefault();
      e.stopPropagation();
      onEscape();
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (value === n) clear();
      else pick(n);
    }
  };

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <span id={`${id}-label`} className="type-label font-medium text-foreground">
          Execution
        </span>
        {value !== null ? (
          <button
            type="button"
            disabled={disabled}
            onClick={clear}
            className="type-micro rounded-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {value} of 5 · Clear
          </button>
        ) : (
          <span className="type-micro text-muted-foreground">Optional</span>
        )}
      </div>
      <p id={`${id}-hint`} className="type-micro text-muted-foreground">
        How well did you execute? Ignore the P&amp;L.
      </p>
      <div
        ref={groupRef}
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        aria-keyshortcuts="r"
        className="flex items-center gap-1"
      >
        {([1, 2, 3, 4, 5] as const).map((n) => {
          const checked = value === n;
          const filled = value !== null && n <= value;
          return (
            <button
              key={n}
              ref={(el) => {
                buttons.current[n - 1] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={`${n} of 5 stars, your execution rating`}
              tabIndex={n === activeTab ? 0 : -1}
              disabled={disabled}
              onClick={() => (checked ? clear() : pick(n))}
              onKeyDown={(e) => onKeyDown(e, n)}
              className={cn(
                "inline-flex size-8 items-center justify-center rounded-md outline-none transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring max-sm:size-10",
                "disabled:cursor-not-allowed disabled:opacity-60",
              )}
            >
              <Star
                aria-hidden
                strokeWidth={1.5}
                className={cn("size-4 transition-colors", filled ? "fill-moonlight text-moonlight" : "fill-none text-muted-foreground/50")}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

const SPOKEN: Record<LetterGrade, string> = { "A+": "Within the rules, A+", A: "Within the rules", B: "Within the rules", X: "Rule break" };

export function GradeMark({
  letter,
  score,
  executionStars,
  discretionary = false,
  size = "md",
  align = false,
  celebrateId,
  detail,
  className,
}: {
  /** The stored grade's class: ✕ marks a rule break, A+ the laurel; null with `discretionary`: the tag; null otherwise: the score only. */
  letter: LetterGrade | null;
  /** Rules (or sections) kept of those that applied, shown as "9/10"; leave out where the caller shows it. */
  score?: { readonly passed: number; readonly total: number } | null;
  /** Optional subjective 1–5 execution stars (12 Dec 2026); `null` = explicitly unrated in compact star mode (no empty stars). */
  executionStars?: number | null;
  /** Added to the spoken label, e.g. "hard rule missed". */
  detail?: string;
  discretionary?: boolean;
  size?: "sm" | "md" | "lg";
  /** Reserve a fixed-width trailing slot (`w-5`) for the laurel / ✕ so table rows align vertically. */
  align?: boolean;
  celebrateId?: string;
  className?: string;
}) {
  const starMode = executionStars !== undefined;
  const glyph =
    letter === "A+" ? (
      <APlusLaurel size={size === "lg" ? 20 : 16} celebrateId={celebrateId} />
    ) : letter === "X" ? (
      <span aria-hidden className={cn("font-semibold leading-none text-crimson", size === "lg" ? "text-lg" : size === "sm" ? "text-xs" : "text-sm")}>
        ✕
      </span>
    ) : null;

  if (discretionary) {
    return (
      <span className={cn("inline-flex items-center gap-1.5", className)}>
        {typeof executionStars === "number" ? <ExecutionStarsDisplay stars={executionStars} size={size === "lg" ? "md" : "sm"} /> : null}
        <DiscretionaryTag detail={detail} />
      </span>
    );
  }

  const text = size === "lg" ? "text-lg" : size === "sm" ? "text-xs" : "text-sm";
  const kept = score && score.total ? `${score.passed}/${score.total}` : null;

  if (starMode) {
    const labelParts = [
      typeof executionStars === "number" ? `${executionStars} of 5 stars, your execution rating` : "Not rated",
      kept ? `${kept} rules kept` : null,
      letter === "A+" ? "A+" : letter === "X" ? "Rule break" : null,
      detail,
    ].filter(Boolean);
    const label = labelParts.join(" · ");
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        data-mark={letter ?? undefined}
        className={cn("inline-grid grid-cols-[auto_1.25rem] items-center gap-1", className)}
      >
        <span className="inline-flex min-w-[68px] items-center justify-end">
          {typeof executionStars === "number" ? (
            <ExecutionStarsDisplay stars={executionStars} size={size === "lg" ? "md" : "sm"} />
          ) : !glyph ? (
            <span aria-hidden className="type-label text-muted-foreground">
              —
            </span>
          ) : null}
        </span>
        <span className="inline-flex w-5 items-center justify-center">{glyph}</span>
      </span>
    );
  }

  if (letter === null && !kept) return null;
  const label = [kept ? `${kept} rules kept` : null, letter ? SPOKEN[letter] : null, detail].filter(Boolean).join(" · ");

  if (align) {
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        data-mark={letter ?? undefined}
        className={cn("inline-grid grid-cols-[auto_1.25rem] items-center gap-1", className)}
      >
        {kept ? (
          <span aria-hidden className={cn("text-right font-semibold tabular-nums leading-none", text, letter === "X" ? "text-crimson" : "text-foreground")}>
            {kept}
          </span>
        ) : (
          <span aria-hidden />
        )}
        <span className="inline-flex w-5 items-center justify-center">{glyph}</span>
      </span>
    );
  }

  return (
    <span className={cn("inline-flex items-center gap-1", className)} data-mark={letter ?? undefined}>
      <span role="img" aria-label={label} title={label} className={cn("inline-flex items-center gap-1 font-semibold tabular-nums leading-none", text)}>
        {kept ? (
          <span aria-hidden className={letter === "X" ? "text-crimson" : "text-foreground"}>
            {kept}
          </span>
        ) : null}
        {letter === "X" ? (
          <span aria-hidden className="text-crimson">
            ✕
          </span>
        ) : null}
      </span>
      {letter === "A+" ? <APlusLaurel size={size === "lg" ? 20 : 16} celebrateId={celebrateId} /> : null}
    </span>
  );
}

/** The trade's rules-vs-results chip; "Broke rules · won" carries the ochre ⚠ (cell to watch). */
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

const sumNetR = (a: OutcomeCell, b: OutcomeCell, c: OutcomeCell) => {
  const n = a.trades + b.trades + c.trades;
  if (!n) return { n: 0, avgR: null as number | null };
  const total = (a.netR ?? 0) + (b.netR ?? 0) + (c.netR ?? 0);
  return { n, avgR: total / n };
};

/**
 * Rules vs results (12 Dec 2026, replacing Process vs outcome):
 * - Hero figure: % within the rules · of N
 * - Expectancy gap headline: average net R per trade for Kept rules vs Broke rules (greyed under 10)
 * - True 2×2 matrix: rows Kept rules / Broke rules, columns Won / Lost, cells shaded by count in
 *   neutral ink tint (never laurel/terracotta), with ochre ⚠ on Broke rules · won.
 */
export function ProcessMix({
  cells,
  discretionary = 0,
  label = "Rules vs results",
  className,
}: {
  cells: Readonly<Record<ProcessOutcome, OutcomeCell>>;
  discretionary?: number;
  label?: string;
  className?: string;
}) {
  const keptRow = sumNetR(cells["earned-win"], cells["good-loss"], cells["kept-breakeven"]);
  const brokeRow = sumNetR(cells["lucky-win"], cells["earned-loss"], cells["broke-breakeven"]);
  const total = keptRow.n + brokeRow.n;
  const pct = total ? Math.round((keptRow.n / total) * 100) : null;
  const be = cells["kept-breakeven"].trades + cells["broke-breakeven"].trades;
  const maxCell = Math.max(1, cells["earned-win"].trades, cells["good-loss"].trades, cells["lucky-win"].trades, cells["earned-loss"].trades);
  const r = (v: number | null) => (v === null ? "—" : formatR(v));

  const cell = (o: ProcessOutcome) => {
    const c = cells[o];
    const share = c.trades ? c.trades / maxCell : 0;
    const tintPct = c.trades ? Math.round(4 + share * 12) : 0;
    const watch = o === "lucky-win" && c.trades > 0;
    return (
      <div
        key={o}
        data-outcome={o}
        style={tintPct ? { backgroundColor: `color-mix(in srgb, var(--ct-foreground) ${tintPct}%, var(--ct-raised))` } : undefined}
        className={cn(
          "flex flex-col justify-center gap-0.5 rounded-md bg-raised px-3 py-2.5",
          watch && "border border-ochre/60",
        )}
      >
        <span className={cn("type-label inline-flex items-center gap-1 tabular-nums", !c.trades && "text-muted-foreground")}>
          {watch ? <AlertTriangle aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0 text-ochre" /> : null}
          <span className="font-semibold text-foreground">{c.trades}</span>
          {c.trades ? <span className="text-muted-foreground">· {r(c.netR)}</span> : null}
        </span>
      </div>
    );
  };

  const spoken = [
    `${label}: ${pct === null ? "nothing graded" : `${pct}% within the rules, of ${total}`}`,
    ...(["earned-win", "good-loss", "lucky-win", "earned-loss"] as const).map(
      (o) => `${PROCESS_OUTCOME_LABELS[o].label} ${cells[o].trades}${cells[o].trades ? `, ${r(cells[o].netR)}` : ""}`,
    ),
    be ? `${be} breakeven` : null,
    discretionary ? `${discretionary} discretionary, apart` : null,
  ]
    .filter(Boolean)
    .join("; ");

  return (
    <figure role="img" aria-label={spoken} className={cn("flex w-full flex-col gap-3", className)} data-process-mix>
      <div className="flex items-baseline justify-between gap-3" aria-hidden>
        <span className="type-label text-muted-foreground">{label}</span>
        {discretionary ? <span className="type-micro text-muted-foreground">+ {discretionary} discretionary, apart</span> : null}
      </div>
      <div className="flex flex-col gap-1" aria-hidden>
        <div className="flex items-baseline gap-2">
          <span className="type-figure text-foreground" data-within>
            {pct === null ? "—" : `${pct}%`}
          </span>
          <span className="type-label text-muted-foreground">within the rules{total ? ` · of ${total}` : ""}</span>
        </div>
        {total > 0 ? (
          <p className="type-micro tabular-nums text-muted-foreground">
            <span>
              Kept rules:{" "}
              <span className={cn("font-medium", !isSmallSample(keptRow.n) && "text-foreground")}>
                {keptRow.avgR === null ? "—" : `${formatR(keptRow.avgR)} a trade`}
              </span>{" "}
              ({keptRow.n})
            </span>
            <span className="mx-1.5">·</span>
            <span>
              Broke rules:{" "}
              <span className={cn("font-medium", !isSmallSample(brokeRow.n) && "text-foreground")}>
                {brokeRow.avgR === null ? "—" : `${formatR(brokeRow.avgR)} a trade`}
              </span>{" "}
              ({brokeRow.n})
            </span>
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-1.5" aria-hidden>
        <span />
        <span className="type-micro px-1 text-muted-foreground">Won</span>
        <span className="type-micro px-1 text-muted-foreground">Lost</span>
        <span className="type-micro pr-2 text-muted-foreground">Kept rules</span>
        {cell("earned-win")}
        {cell("good-loss")}
        <span className="type-micro pr-2 text-muted-foreground">Broke rules</span>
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
