import type { ReactNode } from "react";
import { isSmallSample } from "@/components/sample-size";
import { ClearFiltersButton } from "./live-filter-bar";

/** What the header's filters and dates cover, said once above the figures they change (ui-reviewer, 29 Nov). */
export function FilterScope({ trades, rangeLabel, note }: { trades: number; rangeLabel: string; note?: string }) {
  const small = isSmallSample(trades);
  return (
    <p className="type-label text-muted-foreground" role="status">
      Filtered: {trades} {trades === 1 ? "trade" : "trades"} · {rangeLabel}
      {small ? " · under 10 trades, so the figures are greyed" : ""}
      {note ? `. ${note}` : ""}
    </p>
  );
}

/** design-direction §4: a filtered set under 10 trades is greyed, whatever its colours say. Text is recoloured to muted (AA holds); only shapes fade. */
export function Greyed({ when, children }: { when: boolean; children: ReactNode }) {
  return when ? <div className="[&_.tabular-nums]:text-muted-foreground! [&_.type-kpi]:text-muted-foreground! [&_.type-kpi-hero]:text-muted-foreground! [&_svg_text]:fill-muted-foreground [&_svg:not(.lucide)_path]:opacity-60 [&_svg:not(.lucide)_polygon]:opacity-60 [&_svg:not(.lucide)_circle]:opacity-60 [&_svg:not(.lucide)_rect]:opacity-60">{children}</div> : <>{children}</>;
}

/** No trade matches: say so, with the one next step. */
export function NoMatches({ children }: { children?: ReactNode }) {
  return (
    <div className="card-surface flex flex-wrap items-center justify-between gap-4 p-6">
      <p className="type-body text-muted-foreground" role="status">
        No trades match these filters and dates.
      </p>
      <ClearFiltersButton />
      {children}
    </div>
  );
}
