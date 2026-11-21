import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

export interface HeatMapCell {
  /** ISO date, e.g. "2026-11-19". */
  readonly date: string;
  /** 0 = nothing, 1 = full; null = nothing to score that day (drawn as an empty dashed outline, not as 0). */
  readonly value: number | null;
  /** Spoken and hover text, e.g. "19 Nov: 4 of 5 rules followed". */
  readonly label: string;
}

/** Moonlight mixed into the cell, per level. Level 0 is a quiet neutral fill with a solid control-border edge. */
const LEVELS = ["0%", "30%", "55%", "78%", "100%"] as const;
const ALL_DAYS = ["Mon", "", "Wed", "", "Fri", "", ""] as const;
const WEEK_DAYS = ["Mon", "", "Wed", "", "Fri"] as const;

function level(value: number): number {
  if (value <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil(value * 4)));
}

const fill = (mix: string): CSSProperties =>
  mix === "0%"
    ? { backgroundColor: "color-mix(in srgb, var(--color-foreground) 9%, var(--color-surface))", boxShadow: "inset 0 0 0 1px var(--control-border)" }
    : { backgroundColor: `color-mix(in srgb, var(--color-moonlight) ${mix}, var(--color-surface))` };

const isWeekday = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return d >= 1 && d <= 5;
};

/** The empty-day cell: a dashed control-border outline (≥ 3:1 on every ground), so "nothing to score" never reads as 0%. */
export function EmptyCell({ className }: { className?: string }) {
  return <span aria-hidden className={cn("inline-block rounded-[3px] border border-dashed border-(--control-border)", className)} />;
}

/**
 * Day-per-cell heat map for the Progress Tracker (design-direction §2.10). Weeks run left to
 * right, Monday at the top. Intensity is moonlight (information), never win or loss colour.
 * `weekdaysOnly` drops Saturday and Sunday rows; `size="lg"` uses larger cells to fill a wide card.
 */
export function HeatMap({
  cells: input,
  weekdaysOnly = false,
  size = "sm",
  className,
}: {
  cells: readonly HeatMapCell[];
  weekdaysOnly?: boolean;
  size?: "sm" | "lg";
  className?: string;
}) {
  const cells = weekdaysOnly ? input.filter((c) => isWeekday(c.date)) : input;
  if (cells.length === 0) return null;
  const rows = weekdaysOnly ? 5 : 7;
  const first = new Date(`${cells[0]!.date}T00:00:00Z`);
  const lead = Math.min(rows - 1, (first.getUTCDay() + 6) % 7);
  const columns = Math.ceil((lead + cells.length) / rows);
  const cell = size === "lg" ? "1.5rem" : "1rem";
  const cellClass = size === "lg" ? "size-6" : "size-4";
  // A month label sits over the week column where that month's first shown day falls; the later month wins a shared column.
  const months = new Map<number, string>();
  let lastMonth = -1;
  cells.forEach((c, i) => {
    const date = new Date(`${c.date}T00:00:00Z`);
    if (date.getUTCMonth() !== lastMonth) {
      lastMonth = date.getUTCMonth();
      const column = Math.floor((lead + i) / rows);
      // A column that holds the start of a new month is labelled with that month.
      months.set(column, date.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }));
    }
  });
  const days = weekdaysOnly ? WEEK_DAYS : ALL_DAYS;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex gap-2 pl-9" aria-hidden>
        <div className="grid grid-flow-col gap-1" style={{ gridTemplateColumns: `repeat(${columns}, ${cell})` }}>
          {Array.from({ length: columns }, (_, column) => (
            <span key={column} className="type-micro h-4 whitespace-nowrap text-muted-foreground normal-case">
              {months.get(column) ?? ""}
            </span>
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <div className="grid w-7 gap-1" style={{ gridTemplateRows: `repeat(${rows}, ${cell})` }} aria-hidden>
          {days.map((day, i) => (
            <span key={i} className="type-micro flex items-center text-muted-foreground">
              {day}
            </span>
          ))}
        </div>
        <ul className="grid grid-flow-col justify-start gap-1" style={{ gridTemplateRows: `repeat(${rows}, ${cell})` }} aria-label="Activity per day">
          {Array.from({ length: lead }, (_, i) => (
            <li key={`pad-${i}`} aria-hidden className={cellClass} />
          ))}
          {cells.map((c) => {
            if (c.value === null) {
              return (
                <li key={c.date} title={c.label} className={cn(cellClass, "rounded-[3px] border border-dashed border-(--control-border)")}>
                  <span className="sr-only">{c.label}</span>
                </li>
              );
            }
            return (
              <li key={c.date} title={c.label} className={cn(cellClass, "rounded-[3px]")} style={fill(LEVELS[level(c.value)]!)}>
                <span className="sr-only">{c.label}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="type-label flex items-center gap-1.5 text-muted-foreground" aria-hidden>
        Less
        {LEVELS.map((mix) => (
          <span key={mix} className="size-3 rounded-[3px]" style={fill(mix)} />
        ))}
        More
      </p>
    </div>
  );
}
