import { useId, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** design-direction §4: grey out any figure under about 10 trades. */
export const SMALL_SAMPLE = 10;

export function isSmallSample(trades: number, threshold: number = SMALL_SAMPLE): boolean {
  return trades < threshold;
}

type RuleSample = { readonly kept: number; readonly missed: number };

/** Each average in a rule cost needs its own sample of trades with R as graded. */
export const isSmallRuleSample = ({ kept, missed }: RuleSample) => isSmallSample(Math.min(kept, missed));
export const ruleCounts = ({ kept, missed }: RuleSample) => `${kept} kept · ${missed} missed`;
export const RULE_SAMPLE_NOTE = `Rule costs are greyed if either group has fewer than ${SMALL_SAMPLE} trades with R.`;

export interface SampleSizedProps {
  /** How many trades the figure is based on. Always shown. */
  readonly trades: number;
  readonly threshold?: number;
  readonly children: ReactNode;
  readonly className?: string;
  /** The card's one Low sample pill (V1.1 P0-5), for a card whose only figure this is. */
  readonly pill?: boolean;
}

/**
 * The one "Low sample" pill of a card (V1.1 P0-5): in its header, not on every row or figure. Rows
 * and figures under the threshold stay greyed with their trade count; the pill says why.
 */
export function LowSamplePill({ text }: { text: string }) {
  const id = useId();
  return (
    <Tooltip>
      <span id={id} className="sr-only">
        {text}
      </span>
      <TooltipTrigger aria-describedby={id} className="type-micro cursor-help whitespace-nowrap rounded-sm border border-[var(--control-border)] bg-raised px-1.5 text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Low sample
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{text}</TooltipContent>
    </Tooltip>
  );
}

/**
 * Wraps a statistic with its trade count. Under the threshold the figure is greyed and
 * explains itself, so a 100% win rate on two trades cannot pass as a finding.
 */
export function SampleSized({ trades, threshold = SMALL_SAMPLE, children, className, pill = false }: SampleSizedProps) {
  const small = isSmallSample(trades, threshold);
  const count = (
    <span className="type-label whitespace-nowrap text-muted-foreground tabular-nums">
      {trades} {trades === 1 ? "trade" : "trades"}
    </span>
  );

  if (!small) {
    return (
      <span className={cn("inline-flex flex-wrap items-baseline gap-2", className)}>
        {children}
        {count}
      </span>
    );
  }

  const figure = (
    <Tooltip>
      <TooltipTrigger
        className={cn(
          "inline-flex cursor-help flex-wrap items-baseline gap-2 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        {/* Greyed by colour, not opacity, so the text keeps its contrast; no dotted underline on hero/KPI numerals (P1-6). */}
        <span className="text-muted-foreground **:text-muted-foreground">
          {children}
        </span>
        {count}
        <span className="sr-only"> (low sample)</span>
      </TooltipTrigger>
      <TooltipContent>
        Fewer than {threshold} trades. Too few to draw a conclusion.
      </TooltipContent>
    </Tooltip>
  );
  if (!pill) return figure;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {figure}
      <LowSamplePill text={`Fewer than ${threshold} trades, so this figure is greyed.`} />
    </span>
  );
}
