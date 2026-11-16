import { cn } from "@/lib/utils";

export interface HeatMapCell {
  /** ISO date, e.g. "2026-11-19". */
  readonly date: string;
  /** 0 = nothing, 1 = full. */
  readonly value: number;
  /** Spoken and hover text, e.g. "19 Nov: 4 of 5 rules followed". */
  readonly label: string;
}

const LEVELS = ["0%", "22%", "44%", "68%", "92%"] as const;

function level(value: number): number {
  if (value <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil(value * 4)));
}

/**
 * Day-per-cell heat map for the Progress Tracker (design-direction §2.10). Weeks run left to
 * right, Monday at the top. Intensity is moonlight (information), never win or loss colour.
 */
export function HeatMap({ cells, className }: { cells: readonly HeatMapCell[]; className?: string }) {
  if (cells.length === 0) return null;
  const first = new Date(`${cells[0]!.date}T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <ul className="grid grid-flow-col grid-rows-7 justify-start gap-1" aria-label="Rules followed per day">
        {Array.from({ length: lead }, (_, i) => (
          <li key={`pad-${i}`} aria-hidden className="size-3.5" />
        ))}
        {cells.map((cell) => (
          <li
            key={cell.date}
            title={cell.label}
            className="size-3.5 rounded-[3px] bg-raised"
            style={{
              backgroundImage: `linear-gradient(color-mix(in srgb, var(--color-moonlight) ${LEVELS[level(cell.value)]}, transparent) 0 0)`,
            }}
          >
            <span className="sr-only">{cell.label}</span>
          </li>
        ))}
      </ul>
      <p className="type-label flex items-center gap-1.5 text-muted-foreground" aria-hidden>
        Less
        {LEVELS.map((mix) => (
          <span
            key={mix}
            className="size-3 rounded-[3px] bg-raised"
            style={{ backgroundImage: `linear-gradient(color-mix(in srgb, var(--color-moonlight) ${mix}, transparent) 0 0)` }}
          />
        ))}
        More
      </p>
    </div>
  );
}
