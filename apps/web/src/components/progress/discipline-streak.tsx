import { LaurelGlyph } from "@/components/glyphs/glyphs";

/** The words under the discipline streak (audit P2-1): what keeps it going, in one place. */
export const DISCIPLINE_STREAK_TIP =
  "Weekdays you closed in your journal with every rule kept. A journaled day with no trades counts. A missed rule, or a trading day you didn't close, starts it again. Today counts once you close it.";

/**
 * The quiet mark beside a discipline streak (audit P2-1): a small bronze laurel with the highest
 * mark reached (5, 10, 25 or 50 days). No motion, no colour beyond the laurel.
 */
export function DisciplineMark({ mark }: { mark: number | null }) {
  if (mark === null) return null;
  return (
    <span className="type-label inline-flex items-center gap-1 text-muted-foreground">
      <span className="inline-flex shrink-0 text-bronze" aria-hidden="true">
        <LaurelGlyph size={14} />
      </span>
      {`${mark}-day mark`}
    </span>
  );
}
