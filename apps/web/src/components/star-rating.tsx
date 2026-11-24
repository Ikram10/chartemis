import { isAPlusExecution, RATING_SCALE, reviewVerdict, RUBRIC_STARS, type StarNumber } from "@chartemis/core";
import { OctagonX, ShieldAlert, Star } from "lucide-react";
import { APlusLaurel } from "@/components/a-plus-laurel";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface StarGrade {
  readonly star: StarNumber;
  readonly passed: boolean;
  /** The review's reason for this star. Required for a fail in the rubric template. */
  readonly reason?: string;
}

export interface StarRatingProps {
  /** Five grades, or null for a trade that has not been reviewed. */
  readonly grades: readonly StarGrade[] | null;
  /** "compact" for tables (stars + count); "detailed" for the trade page (one row per star). */
  readonly variant?: "compact" | "detailed";
  /**
   * The review carries an automatic fail. The verdict is then "Rule break, review required" whatever
   * the stars, and the fail shows as its own flag (Q18, audit_rubric §1).
   */
  readonly automaticFail?: boolean;
  /** A No stop or Data quality flag is unresolved: the stars stand, the A+ laurel waits (Q80). */
  readonly dataFlag?: boolean;
  /** Hide the "Not reviewed" words (still read aloud) where a Reviewed column already says it. */
  readonly quietUnreviewed?: boolean;
  /** The trade's id: its A+ laurel gives its one brief gold shimmer here (design-direction §6). Trade page only. */
  readonly celebrateId?: string;
  readonly className?: string;
}

/**
 * The five-star rubric (audit_rubric §1): each star is a pass or a fail against the trade's
 * own model, with a reason. Passed stars are laurel and filled; failed stars are empty outlines
 * with the word "Fail" and the n/5 count, so the state never depends on colour. Crimson is kept
 * for rule breaks: one failed star is not a rule break (4/5 is "acceptable"). Automatic fails
 * are a separate flag.
 */
function Verdict({ passed, automaticFail }: { passed: number; automaticFail: boolean }) {
  const verdict = reviewVerdict(passed, automaticFail);
  if (verdict === "rule-break") {
    return (
      <div className="flex flex-col items-end gap-1">
        <p className="type-label inline-flex items-center gap-1.5 text-crimson">
          <ShieldAlert aria-hidden strokeWidth={1.5} className="size-3.5" />
          {RATING_SCALE[verdict]}
        </p>
        {automaticFail ? (
          <p className="type-label inline-flex items-center gap-1.5 text-crimson">
            <OctagonX aria-hidden strokeWidth={1.5} className="size-3.5" />
            Automatic fail
          </p>
        ) : null}
      </div>
    );
  }
  return <p className="type-label text-muted-foreground">{RATING_SCALE[verdict]}</p>;
}

/** In tables: a crimson icon after n/5 when the verdict is a rule break; an automatic fail says so (Q18). */
function CompactFlag({ passed, automaticFail }: { passed: number; automaticFail: boolean }) {
  if (reviewVerdict(passed, automaticFail) !== "rule-break") return null;
  const Icon = automaticFail ? OctagonX : ShieldAlert;
  const label = automaticFail ? `${RATING_SCALE["rule-break"]}: automatic fail` : RATING_SCALE["rule-break"];
  return (
    <Tooltip>
      <TooltipTrigger aria-label={label} className="rounded-sm text-crimson outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Icon aria-hidden strokeWidth={1.5} className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function StarRating({ grades, variant = "compact", automaticFail = false, dataFlag = false, quietUnreviewed = false, celebrateId, className }: StarRatingProps) {
  if (!grades) {
    return (
      <span className={cn("type-label inline-flex items-center gap-1.5 text-muted-foreground", className)}>
        <span className="flex gap-0.5" aria-hidden>
          {RUBRIC_STARS.map((s) => (
            <Star key={s.star} strokeWidth={1.5} strokeDasharray="2 2.5" className="size-3" />
          ))}
        </span>
        <span className={quietUnreviewed ? "sr-only" : undefined}>Not reviewed</span>
      </span>
    );
  }

  const byStar = new Map(grades.map((g) => [g.star, g]));
  const passed = grades.filter((g) => g.passed).length;
  const summary = `${passed}/5`;
  const laurel = isAPlusExecution(passed, automaticFail, dataFlag) ? (
    <APlusLaurel size={variant === "compact" ? 16 : 20} celebrateId={celebrateId} />
  ) : null;

  if (variant === "compact") {
    return (
      <span className={cn("type-label inline-flex items-center gap-1.5", className)}>
        <span className="flex gap-0.5">
          {RUBRIC_STARS.map((s) => {
            const grade = byStar.get(s.star);
            const ok = grade?.passed ?? false;
                        return (
              <Tooltip key={s.star}>
                <TooltipTrigger
                  aria-label={`Star ${s.numeral}, ${s.name}: ${ok ? "pass" : "fail"}`}
                  className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Star
                    aria-hidden
                    strokeWidth={1.5}
                    className={cn("size-3", ok ? "fill-laurel text-laurel" : "text-muted-foreground")}
                  />
                </TooltipTrigger>
                <TooltipContent>
                  {s.numeral} · {s.name}: {ok ? "Pass" : "Fail"}
                  {grade?.reason ? ` — ${grade.reason}` : ""}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </span>
        <span className="tabular-nums">{summary}</span>
        {laurel}
        <CompactFlag passed={passed} automaticFail={automaticFail} />
      </span>
    );
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-baseline justify-between gap-4">
        <p className="type-card-title inline-flex items-center gap-1.5 tabular-nums">
          {summary} stars {laurel}
        </p>
        <Verdict passed={passed} automaticFail={automaticFail} />
      </div>
      <ol className="flex flex-col">
        {RUBRIC_STARS.map((s) => {
          const grade = byStar.get(s.star);
          const ok = grade?.passed ?? false;
                    return (
            <li key={s.star} className="grid grid-cols-[20px_28px_1fr_auto] items-start gap-x-2 border-t border-border py-2.5">
              <Star
                aria-hidden
                strokeWidth={1.5}
                className={cn("mt-0.5 size-4", ok ? "fill-laurel text-laurel" : "text-muted-foreground")}
              />
              <span className="type-label pt-0.5 text-muted-foreground">{s.numeral}</span>
              <div className="flex flex-col">
                <span className="type-body">{s.name}</span>
                {grade?.reason ? <span className="type-label text-muted-foreground">{grade.reason}</span> : null}
              </div>
              <span className={cn("type-label pt-0.5 font-semibold", ok ? "text-laurel" : "text-foreground")}>
                {ok ? "Pass" : "Fail"}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
