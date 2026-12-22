"use client";

import { X } from "lucide-react";
import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { DayState } from "@/lib/progress/view";
import { cn } from "@/lib/utils";

export interface HeatMapCell {
  /** ISO date, e.g. "2026-11-19". */
  readonly date: string;
  /** 0 = nothing, 1 = full; null = nothing to score that day (drawn as an empty dashed outline, not as 0). */
  readonly value: number | null;
  /** Spoken and hover text, e.g. "19 Nov: 4 of 5 rules followed". */
  readonly label: string;
}

/** Brass mixed into the cell, per level (design refresh, 7 Dec 2026: a scored day is earned). Level 0 is a quiet neutral fill with a solid control-border edge. */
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

/** What a day's mark says, in the legend and to screen readers (premium Progress). */
export const DAY_STATE_LABEL: Record<DayState, string> = { completed: "All met", partial: "Partly met", missed: "Missed", open: "Still open", none: "Nothing to score" };

/** Shape first, colour second: solid, half filled, a cross, a ring with a dot, a dashed outline. */
const STATE_CLASS: Record<DayState, string> = {
  completed: "bg-moonlight",
  partial: "border border-moonlight bg-[linear-gradient(to_top,var(--color-moonlight)_50%,transparent_50%)]",
  missed: "border border-(--control-border)",
  open: "border-2 border-moonlight",
  none: "border border-dashed border-(--control-border)",
};
const StateGlyph = ({ state, className }: { state: DayState; className?: string }) =>
  state === "missed" ? <X aria-hidden strokeWidth={2.5} className={cn("text-ochre", className)} /> : state === "open" ? <span aria-hidden className="size-1.5 rounded-full bg-moonlight" /> : null;

/** One state's mark on its own, for a legend or a small trend. */
export function DayStateMark({ state, className }: { state: DayState; className?: string }) {
  return (
    <span aria-hidden className={cn("inline-flex size-3.5 shrink-0 items-center justify-center rounded-[3px]", STATE_CLASS[state], className)}>
      <StateGlyph state={state} className="size-2.5" />
    </span>
  );
}

/** The legend for a map drawn with `states`: placed by the page, so it never scrolls away with the map. */
export function DayStateLegend() {
  return (
    <ul className="type-label flex flex-wrap gap-x-4 gap-y-1.5 text-muted-foreground" aria-label="What each mark means">
      {(Object.keys(DAY_STATE_LABEL) as DayState[]).map((state) => (
        <li key={state} className="flex items-center gap-1.5">
          <DayStateMark state={state} />
          {DAY_STATE_LABEL[state]}
        </li>
      ))}
    </ul>
  );
}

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
 * The map is one Tab stop, on the newest day: arrows move by day and week, Home and End jump to
 * the ends, and the focused day shows the same tooltip as hover.
 */
export function HeatMap({
  cells: input,
  weekdaysOnly = false,
  size = "sm",
  states,
  className,
}: {
  cells: readonly HeatMapCell[];
  weekdaysOnly?: boolean;
  /** `fluid` takes its cell size from `--heat-cell`, set by the card around it. */
  size?: "sm" | "lg" | "fluid";
  /** Premium Progress: how each day ended, by date. Days are then marks with a legend, not shades. */
  states?: ReadonlyMap<string, DayState>;
  className?: string;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const cells = weekdaysOnly ? input.filter((c) => isWeekday(c.date)) : input;
  if (cells.length === 0) return null;
  const rows = weekdaysOnly ? 5 : 7;
  const first = new Date(`${cells[0]!.date}T00:00:00Z`);
  const lead = Math.min(rows - 1, (first.getUTCDay() + 6) % 7);
  const columns = Math.ceil((lead + cells.length) / rows);
  const cell = size === "fluid" ? "var(--heat-cell)" : size === "lg" ? "1.5rem" : "1rem";
  const cellClass = size === "fluid" ? "size-(--heat-cell)" : size === "lg" ? "size-6" : "size-4";
  const last = cells.length - 1;
  const current = focused === null ? last : Math.min(focused, last);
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

  const stateOf = (c: HeatMapCell): DayState | null => (states ? (states.get(c.date) ?? "none") : null);
  const text = (c: HeatMapCell) => {
    const state = stateOf(c);
    return state && state !== "none" ? `${c.label} · ${DAY_STATE_LABEL[state]}` : c.label;
  };

  const onKeyDown = (e: KeyboardEvent, i: number) => {
    // Leave browser shortcuts such as Alt+Left alone.
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const row = (lead + i) % rows;
    const target: Record<string, number | null> = {
      ArrowUp: row > 0 ? i - 1 : null,
      ArrowDown: row < rows - 1 ? i + 1 : null,
      ArrowLeft: i - rows,
      ArrowRight: i + rows,
      Home: 0,
      End: last,
    };
    if (!(e.key in target)) return;
    e.preventDefault();
    const next = target[e.key];
    if (next === null || next === undefined || next < 0 || next > last) return;
    setFocused(next);
    listRef.current?.querySelector<HTMLElement>(`[data-heat-cell="${next}"]`)?.focus();
  };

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
        <ul ref={listRef} data-dense className="grid grid-flow-col justify-start gap-1 pr-1" style={{ gridTemplateRows: `repeat(${rows}, ${cell})` }} aria-label="Activity per day">
          {Array.from({ length: lead }, (_, i) => (
            <li key={`pad-${i}`} aria-hidden className={cellClass} />
          ))}
          {cells.map((c, i) => (
            <li key={c.date} className={cellClass}>
              <Tooltip>
                <TooltipTrigger
                  data-heat-cell={i}
                  aria-label={text(c)}
                  data-day-state={stateOf(c) ?? undefined}
                  tabIndex={i === current ? 0 : -1}
                  onFocus={(e) => {
                    setFocused(i);
                    // A narrow card scrolls the map: keep the focused day in view.
                    e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                  }}
                  onKeyDown={(e) => onKeyDown(e, i)}
                  className={cn(
                    // An outline, not a ring: a level-0 cell's inline box-shadow would hide a ring.
                    "block size-full scroll-m-1 cursor-default rounded-[3px] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid",
                    states ? cn("flex items-center justify-center", STATE_CLASS[stateOf(c)!]) : c.value === null && "border border-dashed border-(--control-border)",
                  )}
                  style={states || c.value === null ? undefined : fill(LEVELS[level(c.value)]!)}
                >
                  {states ? <StateGlyph state={stateOf(c)!} className="size-4" /> : null}
                </TooltipTrigger>
                <TooltipContent>{text(c)}</TooltipContent>
              </Tooltip>
            </li>
          ))}
        </ul>
      </div>
      {states ? null : (
        <p className="type-label flex items-center gap-1.5 text-muted-foreground" aria-hidden>
          Less
          {LEVELS.map((mix) => (
            <span key={mix} className="size-3 rounded-[3px]" style={fill(mix)} />
          ))}
          More
        </p>
      )}
    </div>
  );
}
