"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { TagChip } from "@/components/tag-chip";
import type { LiveTrade } from "@/lib/trades/trade-page";
import { GradeSummaryCard, gradeDataFlag } from "./grade-summary";

export { gradeDataFlag };

/**
 * The Strategy tab on a real trade (4C-ii, Challenge C4 / P1-4): reads the stored grade from its
 * snapshot only (CLAUDE.md non-negotiable 3), unified into one GradeSummaryCard with collapsible
 * sections and inline Hard badges (failed sections open by default).
 */
export function LiveStrategyTab({ trade, gradeHref, modelHref, executionStars }: { trade: LiveTrade; gradeHref: string; modelHref: string | null; executionStars?: number | null }) {
  const grade = trade.grade;
  if (!grade) {
    return <GradeSummaryCard trade={trade} gradeHref={gradeHref} />;
  }
  return (
    <div className="flex flex-col gap-5">
      <GradeSummaryCard trade={trade} gradeHref={gradeHref} executionStars={executionStars} />

      {grade.tags.length || grade.emotion ? (
        <section aria-labelledby="trade-tags" className="card-surface flex flex-col gap-3 p-5">
          <h3 id="trade-tags" className="type-card-title">
            Tags
          </h3>
          <div className="flex flex-wrap gap-2">
            {grade.tags.map((t) => (
              <TagChip key={t.id} category={t.category} value={t.value} model={grade.view?.modelName} description={t.description ?? undefined} />
            ))}
          </div>
          {grade.emotion ? <p className="type-label text-muted-foreground">Emotion: {grade.emotion}</p> : null}
        </section>
      ) : null}

      {modelHref ? (
        <Link
          href={modelHref as Route}
          className="type-body self-start rounded-sm px-1 text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          View model
        </Link>
      ) : null}
    </div>
  );
}
