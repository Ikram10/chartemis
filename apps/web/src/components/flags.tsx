import type { ExcursionIssue, StopRejection } from "@chartemis/core";
import { CircleAlert, OctagonX, ShieldAlert, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type Tone = "crimson" | "ochre";

const TONES: Record<Tone, string> = {
  crimson: "text-crimson bg-[color-mix(in_srgb,var(--color-crimson)_var(--tint-strength),transparent)]",
  ochre: "text-ochre bg-[color-mix(in_srgb,var(--color-ochre)_var(--tint-strength),transparent)]",
};

interface FlagProps {
  readonly tone: Tone;
  readonly Icon: LucideIcon;
  readonly label: string;
  /** Why the flag is shown. Opens on hover and on keyboard focus. */
  readonly detail?: ReactNode;
  readonly className?: string;
}

/** A flag is never colour alone: icon + label, and the reason one focus away. */
function Flag({ tone, Icon, label, detail, className }: FlagProps) {
  const classes = cn(
    "type-label inline-flex h-6 items-center gap-1.5 rounded-sm px-2 whitespace-nowrap",
    TONES[tone],
    className,
  );
  const content = (
    <>
      <Icon aria-hidden strokeWidth={1.5} className="size-3.5" />
      <span>{label}</span>
    </>
  );

  if (!detail) return <span className={classes}>{content}</span>;

  return (
    <Tooltip>
      <TooltipTrigger className={cn(classes, "cursor-help outline-none focus-visible:ring-2 focus-visible:ring-ring")}>
        {content}
      </TooltipTrigger>
      <TooltipContent>{detail}</TooltipContent>
    </Tooltip>
  );
}

/** Crimson is reserved for rule breaks, automatic fails and limits hit. */
export function RuleBreakBadge({ detail, className }: { detail?: ReactNode; className?: string }) {
  return <Flag tone="crimson" Icon={ShieldAlert} label="Rule break" detail={detail} className={className} />;
}

/**
 * Automatic fail: a missed hard rule, a separate flag beside the stars, never a star (Q18). `rule` is the
 * rule's text, shown as "Hard rule missed: …"; leave it out where the rule is printed beside the flag.
 */
export function AutoFailFlag({ rule, className }: { rule?: string; className?: string }) {
  return <Flag tone="crimson" Icon={OctagonX} label="Automatic fail" detail={rule ? `${HARD_RULE_MISSED}: ${rule}` : undefined} className={className} />;
}

/** The one wording for a missed hard rule, wherever its text is shown (ui-reviewer, 26 Nov 2026). */
export const HARD_RULE_MISSED = "Hard rule missed";

const STOP_REASONS: Record<StopRejection, string> = {
  "no-stop": "This trade has no stop loss, so R cannot be calculated.",
  "stop-equals-entry": "The stop recorded equals the entry price, so it is not a usable stop and R cannot be calculated.",
  "stop-on-profit-side": "The stop recorded is on the profit side of the entry, so it is not a usable stop.",
};

/** Shown in place of R when there is no usable stop. R is never left blank (design-direction §3). */
export function NoStopFlag({ reason = "no-stop", className }: { reason?: StopRejection; className?: string }) {
  return (
    <Flag
      tone="ochre"
      Icon={TriangleAlert}
      label="No stop"
      detail={STOP_REASONS[reason]}
      className={className}
    />
  );
}

const EXCURSION_REASONS: Record<ExcursionIssue, string> = {
  "mfe-worse-than-exit": "The best price recorded (MFE) is worse than the best exit.",
  "mae-better-than-entry": "The worst price recorded (MAE) is better than the entry price.",
  "mfe-worse-than-entry": "The best price recorded (MFE) is worse than the entry price.",
  "mae-better-than-exit": "The worst price recorded (MAE) is better than the worst exit.",
};

/** Shown in place of a number that failed a sanity check (design-direction §3). */
export function DataQualityFlag({ issues, detail, className }: { issues: readonly ExcursionIssue[]; detail?: ReactNode; className?: string }) {
  return (
    <Flag
      tone="ochre"
      Icon={CircleAlert}
      label="Data quality"
      detail={
        detail ?? <ul className="flex flex-col gap-1">
          {issues.map((issue) => (
            <li key={issue}>{EXCURSION_REASONS[issue]}</li>
          ))}
        </ul>
      }
      className={className}
    />
  );
}

/** A review note typed its own levels and they disagree with the trade fields (design-direction §3). */
export function LegacyLevelsFlag({ reasons, className }: { reasons: readonly string[]; className?: string }) {
  return (
    <Flag
      tone="ochre"
      Icon={CircleAlert}
      label="Data quality"
      detail={
        <ul className="flex flex-col gap-1">
          {reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      }
      className={className}
    />
  );
}
