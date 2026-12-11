"use client";

import { useRef, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

/**
 * A 1–10 scale as one row of pills (audit P1-3, replacing the native selects on Close). A radio
 * group: Tab reaches the chosen pill (or 1), arrow keys move and choose, Home/End jump, Delete or
 * Backspace clears, and choosing the chosen pill again clears it. Selected pills are ink on Marble
 * and foreground on Midnight with a 3:1 ring, never brass (brass is the hunt line only).
 */
export function ScalePills({ label, hint, value, onChange, disabled }: { label: string; hint: string; value: number | null; onChange: (v: number | null) => void; disabled?: boolean }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const focusable = value ?? 1;
  const choose = (n: number) => {
    onChange(n);
    refs.current[n - 1]?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, n: number) => {
    const to = e.key === "ArrowRight" || e.key === "ArrowUp" ? Math.min(10, n + 1) : e.key === "ArrowLeft" || e.key === "ArrowDown" ? Math.max(1, n - 1) : e.key === "Home" ? 1 : e.key === "End" ? 10 : null;
    if (to !== null) {
      e.preventDefault();
      choose(to);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      onChange(null);
      // The tab stop moves to 1 once cleared, so focus goes with it.
      refs.current[0]?.focus();
    }
  };
  const id = `scale-${label.toLowerCase()}`;
  return (
    <div className="flex flex-col gap-1.5">
      <span id={id} className="type-label text-muted-foreground">
        {label}
        <span aria-live="polite" className="ml-2 tabular-nums text-foreground">{value ?? "Not set"}</span>
      </span>
      <div role="radiogroup" aria-labelledby={id} aria-describedby={`${id}-hint`} aria-disabled={disabled || undefined} className="flex flex-wrap gap-1">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
          const on = value === n;
          return (
            <button
              key={n}
              ref={(el) => {
                refs.current[n - 1] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={String(n)}
              tabIndex={n === focusable ? 0 : -1}
              disabled={disabled}
              onClick={() => {
                if (!on) return choose(n);
                onChange(null);
                refs.current[0]?.focus();
              }}
              onKeyDown={(e) => onKey(e, n)}
              className={cn(
                "type-label inline-flex size-8 items-center justify-center rounded-md border tabular-nums transition-colors max-sm:min-h-10 max-sm:min-w-10",
                "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring",
                "disabled:cursor-not-allowed disabled:opacity-60",
                on ? "border-foreground bg-foreground text-background" : "border-(--control-border) bg-surface text-muted-foreground hover:text-foreground",
              )}
            >
              {n}
            </button>
          );
        })}
      </div>
      <span id={`${id}-hint`} className="type-micro text-muted-foreground">
        {hint}
      </span>
    </div>
  );
}
