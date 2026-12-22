import type { Route } from "next";
import Link from "@/components/ui/link";
import { StarRating } from "@/components/star-rating";
import type { TradeListRow } from "@/lib/trades/mapping";
import { cn } from "@/lib/utils";

/**
 * A trade's stored grade in a table or day card (4C-ii): the compact stars, the A+ laurel and the
 * rule-break flags, as in the approved lab table. The laurel waits for a usable stop (Q80).
 * Ungraded live rows offer a direct `Grade` link (P1-5).
 */
export function RatingCell({
  t,
  executionStars,
  hideExecutionStars = false,
  gradeBasePath = "/grade",
  gradeHref,
  gradeLinkClassName,
  ratingClassName,
  linkUngraded = true,
}: {
  t: Pick<TradeListRow, "id" | "tradeType" | "rating" | "graded" | "rStatus">;
  executionStars?: number | null;
  /** When true, renders the Rules kept fraction + verdict mark without replacing it with execution stars (used when Execution has its own column). */
  hideExecutionStars?: boolean;
  gradeBasePath?: string;
  /** Explicit destination override for ungraded rows (e.g. lab fixture slug routes). */
  gradeHref?: string;
  /** Optional extra classes for the ungraded Grade anchor (e.g. 44×44px mobile touch target in S2A). */
  gradeLinkClassName?: string;
  /** Optional extra classes for the compact StarRating trigger (e.g. 44×44px coarse-pointer target in S2C). */
  ratingClassName?: string;
  /** Set false when rendered inside an interactive row `<Link>` or `<button>` (e.g. Notebook trade list). */
  linkUngraded?: boolean;
}) {
  if (t.tradeType !== "live") return <span className="text-muted-foreground">—</span>;
  if (t.rating)
    return (
      <StarRating
        grades={t.rating.grades}
        passMark={t.rating.passMark}
        sectionCount={t.rating.sectionCount}
        automaticFail={t.rating.automaticFail}
        discretionary={t.rating.discretionary}
        overRiskCap={t.rating.overRiskCap}
        dataFlag={t.rating.dataFlag}
        stored={t.rating.stored}
        executionStars={hideExecutionStars ? undefined : executionStars === undefined ? t.rating.executionStars : executionStars}
        className={ratingClassName}
      />
    );
  if (t.graded) return <span className="type-label">Discretionary</span>;
  if (!linkUngraded) return <span className="type-label text-muted-foreground">Not graded</span>;
  return (
    <Link
      href={(gradeHref ?? `${gradeBasePath}/${t.id}`) as Route}
      className={cn(
        "type-label inline-flex items-center rounded-sm font-medium text-muted-foreground underline-offset-4 transition-colors duration-(--duration-ui) hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        gradeLinkClassName,
      )}
    >
      Grade
    </Link>
  );
}
