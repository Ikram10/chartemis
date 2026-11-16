import { cn } from "@/lib/utils";

export interface HeatMapCell {
  /** ISO date, e.g. "2026-11-19". */
  readonly date: string;
  /** 0 = nothing, 1 = full. */
  readonly value: number;
  /** Spoken and hover text, e.g. "19 Nov: 4 of 5 rules followed". */
  readonly label: string;
}

/** Moonlight mixed into the cell, per level. Level 0 is an empty outline. */
const LEVELS = ["0%", "30%", "55%", "78%", "100%"] as const;
const WEEKDAYS = ["Mon", "", "Wed", "", "Fri", "", ""] as const;

function level(value: number): number {
  if (value <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil(value * 4)));
}

const fill = (mix: string) =>
  mix === "0%"
    ? undefined
    : { backgroundColor: `color-mix(in srgb, var(--color-moonlight) ${mix}, var(--color-surface))` };

/**
 * Day-per-cell heat map for the Progress Tracker (design-direction §2.10). Weeks run left to
 * right, Monday at the top. Intensity is moonlight (information), never win or loss colour.
 */
export function HeatMap({ cells, className }: { cells: readonly HeatMapCell[]; className?: string }) {
  if (cells.length === 0) return null;
  const first = new Date(`${cells[0]!.date}T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex gap-2">
        <div className="grid grid-rows-7 gap-1" aria-hidden>
          {WEEKDAYS.map((day, i) => (
            <span key={i} className="type-micro flex h-4 items-center text-muted-foreground">
              {day}
            </span>
          ))}
        </div>
        <ul className="grid grid-flow-col grid-rows-7 justify-start gap-1" aria-label="Activity per day">
          {Array.from({ length: lead }, (_, i) => (
            <li key={`pad-${i}`} aria-hidden className="size-4" />
          ))}
          {cells.map((cell) => {
            const mix = LEVELS[level(cell.value)]!;
            return (
              <li
                key={cell.date}
                title={cell.label}
                className={cn("size-4 rounded-[3px]", mix === "0%" && "ring-1 ring-inset ring-border")}
                style={fill(mix)}
              >
                <span className="sr-only">{cell.label}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="type-label flex items-center gap-1.5 text-muted-foreground" aria-hidden>
        Less
        {LEVELS.map((mix) => (
          <span
            key={mix}
            className={cn("size-3 rounded-[3px]", mix === "0%" && "ring-1 ring-inset ring-border")}
            style={fill(mix)}
          />
        ))}
        More
      </p>
    </div>
  );
}
