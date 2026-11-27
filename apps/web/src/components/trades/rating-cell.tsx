import { StarRating } from "@/components/star-rating";
import type { TradeListRow } from "@/lib/trades/mapping";

/**
 * A trade's stored grade in a table or day card (4C-ii): the compact stars, the A+ laurel and the
 * rule-break flags, as in the approved lab table. The laurel waits for a usable stop (Q80).
 */
export function RatingCell({ t }: { t: Pick<TradeListRow, "tradeType" | "rating" | "graded" | "rStatus"> }) {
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
      />
    );
  if (t.graded) return <span className="type-label">Discretionary</span>;
  return <span className="type-label text-muted-foreground">Not graded</span>;
}
