import { letterGrade, VERDICT_LABELS } from "@chartemis/core";
import { gradeMarkLabel, verdictLabel } from "@/lib/grading/labels";
import { GradeMark } from "@/components/grade-mark";
import { sectionVerdict, type ShownVerdict } from "@/lib/review/section-verdict";
import { OctagonX, ShieldAlert, Star } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** One graded section of a review (a "star" in Ikram's templates), as the model named it. */
export interface StarGrade {
  /** 1-based position among the model's graded sections. */
  readonly star: number;
  readonly title: string;
  /** I–V when the model has exactly five graded sections, else null (design-direction, 25 Nov). */
  readonly numeral: string | null;
  readonly passed: boolean;
  /** The review's reason for this star. Required for a fail in the rubric template. */
  readonly reason?: string;
}

export interface StarRatingProps {
  /** One grade per graded section, or null for a trade that has not been reviewed. */
  readonly grades: readonly StarGrade[] | null;
  /** The model's pass mark (share of sections, e.g. 0.8 = 4 of 5); null = no pass mark (core `meetsPassMark`). */
  readonly passMark: number | null;
  /** Unused since stars left lists (UI upgrade, 10 Dec 2026); kept so callers need no change. */
  readonly sectionCount?: number;
  /** "compact" for tables (stars + count); "detailed" for the trade page (one row per star). */
  readonly variant?: "compact" | "detailed";
  /**
   * The review carries an automatic fail. The verdict is then "Rule break, review required" whatever
   * the stars, and the fail shows as its own flag (Q18, audit_rubric §1).
   */
  readonly automaticFail?: boolean;
  /** A discretionary trade: the verdict is "Discretionary", never "Rule break" (Q101). */
  readonly discretionary?: boolean;
  /** The trade's risk was above the cap: a rule break, no A+ (Q120). */
  readonly overRiskCap?: boolean;
  /** A No stop or Data quality flag is unresolved: the stars stand, the A+ laurel waits (Q80). */
  readonly dataFlag?: boolean;
  /** Hide the "Not reviewed" words (still read aloud) where a Reviewed column already says it. */
  readonly quietUnreviewed?: boolean;
  /**
   * A stored grade (4C-ii): its saved verdict, A+ and score, shown as saved rather than worked out
   * again from the sections (a model graded on rules has none). The data flag still withholds A+ (Q80).
   */
  readonly stored?: { readonly verdict: ShownVerdict; readonly aPlus: boolean; readonly basis: "sections" | "rules"; readonly passed: number; readonly total: number; readonly open?: boolean };
  /** Optional subjective 1–5 execution rating (12 Dec 2026); null = unrated in star mode (no empty stars). */
  readonly executionStars?: number | null;
  /** The trade's id: its A+ laurel gives its one brief gold shimmer here (design-direction §6). Trade page only. */
  readonly celebrateId?: string;
  readonly className?: string;
}

/**
 * A review's graded sections (Ikram's templates: the five stars of audit_rubric §1), each a pass or
 * a fail against the trade's own model, with a reason. Passed marks are laurel and filled; failed
 * ones are empty outlines with the word "Fail" and the n/N count, so the state never depends on
 * colour. Crimson is kept for rule breaks: a score at or above the model's pass mark is within the
 * rules (4/5 in the templates). A missed hard rule (automatic fail) is a rule break whatever the
 * score (Q18), and shows as its own flag. Verdict words are core's (`VERDICT_LABELS`).
 */
type ReviewVerdict = ShownVerdict;

function Verdict({ verdict, automaticFail, aPlus, score }: { verdict: ReviewVerdict | "open"; automaticFail: boolean; aPlus: boolean; score: { passed: number; total: number } }) {
  if (verdict === "rule-break") {
    return (
      <div className="flex flex-col items-end gap-1">
        <p className="type-label inline-flex items-center gap-1.5 text-crimson">
          <ShieldAlert aria-hidden strokeWidth={1.5} className="size-3.5" />
          {VERDICT_LABELS[verdict]}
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
  return (
    <p className="type-label text-muted-foreground">
      {verdictLabel(verdict, score)}
      {aPlus ? " · A+" : ""}
    </p>
  );
}

export function StarRating({
  grades,
  passMark,
  variant = "compact",
  automaticFail = false,
  discretionary = false,
  overRiskCap = false,
  dataFlag = false,
  quietUnreviewed = false,
  stored,
  executionStars,
  celebrateId,
  className,
}: StarRatingProps) {
  // A model graded on rules (no graded sections): "N of M rules followed" and the saved verdict (Q-B).
  if (stored && stored.basis === "rules") {
    const aPlus = stored.aPlus && !dataFlag;
    const text = `${stored.passed} of ${stored.total} rules kept`;
    const letter = letterGrade({ verdict: stored.verdict, aPlus, passed: stored.passed, total: stored.total, passMark, hardMiss: automaticFail, overRiskCap });
    const badge = stored.open ? null : (
      <GradeMark
        letter={letter}
        score={variant === "compact" ? { passed: stored.passed, total: stored.total } : undefined}
        executionStars={variant === "compact" ? executionStars : undefined}
        discretionary={stored.verdict === "discretionary"}
        detail={automaticFail ? "hard rule missed" : undefined}
        size={variant === "compact" ? "sm" : "lg"}
        align={variant === "compact"}
        celebrateId={celebrateId}
      />
    );
    return variant === "compact" ? (
      <span className={cn("type-label inline-flex items-center tabular-nums", className)}>
        {badge}
      </span>
    ) : (
      <div className={cn("flex items-center justify-between gap-4", className)}>
        <p className="type-card-title inline-flex items-center gap-2.5 tabular-nums">
          {badge} {text}
        </p>
        <Verdict verdict={stored.open ? "open" : stored.verdict} score={stored} automaticFail={automaticFail} aPlus={aPlus} />
      </div>
    );
  }
  if (!grades) {
    return (
      <span className={cn("type-label text-muted-foreground", quietUnreviewed && "sr-only", className)}>Not graded</span>
    );
  }

  const sections = [...grades].sort((a, b) => a.star - b.star);
  const passed = sections.filter((g) => g.passed).length;
  const total = sections.length;
  const score = stored ?? { passed, total };
  const summary = `${score.passed}/${score.total}`;
  const worked = sectionVerdict({ passed, total, passMark, automaticFail, discretionary, overRiskCap, unresolvedDataFlag: dataFlag });
  const verdict = stored ? stored.verdict : worked.verdict;
  const aPlus = stored ? stored.aPlus && !dataFlag : worked.aPlus;
  // A stored grade's letter uses its saved score, as the snapshot and dataset paths do.
  const letter = letterGrade({ verdict, aPlus, passed: stored?.passed ?? passed, total: stored?.total ?? total, passMark, hardMiss: automaticFail, overRiskCap });
  const badge = stored?.open ? null : (
    <GradeMark
      letter={letter}
      discretionary={verdict === "discretionary"}
      detail={automaticFail ? "hard rule missed" : undefined}
      size={variant === "compact" ? "sm" : "lg"}
      celebrateId={celebrateId}
    />
  );

  if (variant === "compact") {
    // One compact mark in tables and lists (12 Dec 2026): fixed-width aligned slot so stars + laurel/✕
    // (or rules kept + laurel/✕ when stars aren't wired) line up vertically row to row.
    // Simplified tooltip: concise rules kept + execution rating + failed section titles only.
    const failed = sections.filter((g) => !g.passed);
    const tipParts = [
      verdict === "discretionary" ? "Discretionary" : stored?.open ? "Not fully graded" : gradeMarkLabel(letter, score),
      typeof executionStars === "number" ? `${executionStars}/5 execution` : executionStars === null ? "Not rated" : null,
    ].filter(Boolean);
    const spoken = tipParts.join(" · ");
    return (
      <Tooltip>
        <TooltipTrigger
          aria-label={spoken}
          className={cn("inline-flex items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
        >
          <GradeMark
            letter={stored?.open ? null : letter}
            score={score}
            executionStars={executionStars}
            discretionary={verdict === "discretionary"}
            detail={automaticFail ? "hard rule missed" : undefined}
            size="sm"
            align
            celebrateId={celebrateId}
          />
        </TooltipTrigger>
        <TooltipContent>
          <p className="font-medium">{spoken}</p>
          {failed.length ? (
            <p className="text-muted-foreground">Missed: {failed.map((g) => g.title).join(", ")}</p>
          ) : null}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-center justify-between gap-4">
        <p className="type-card-title inline-flex items-center gap-2.5 tabular-nums">
          {badge} {summary} {score.total === 1 ? "section" : "sections"}
        </p>
        <Verdict verdict={stored?.open ? "open" : verdict} score={score} automaticFail={automaticFail} aPlus={aPlus} />
      </div>
      <ol className="flex flex-col">
        {sections.map((grade) => {
          const ok = grade.passed;
          return (
            <li key={grade.star} className="grid grid-cols-[20px_28px_1fr_auto] items-start gap-x-2 border-t border-border py-2.5">
              <Star
                aria-hidden
                strokeWidth={1.5}
                className={cn("mt-0.5 size-4", ok ? "fill-laurel text-laurel" : "text-muted-foreground")}
              />
              <span className="type-label pt-0.5 text-muted-foreground">{grade.numeral ?? grade.star}</span>
              <div className="flex flex-col">
                <span className="type-body">{grade.title}</span>
                {grade.reason ? <span className="type-label text-muted-foreground">{grade.reason}</span> : null}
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
