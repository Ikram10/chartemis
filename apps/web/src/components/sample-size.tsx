import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** design-direction §4: grey out any figure under about 10 trades. */
export const SMALL_SAMPLE = 10;

export function isSmallSample(trades: number, threshold: number = SMALL_SAMPLE): boolean {
  return trades < threshold;
}

export interface SampleSizedProps {
  /** How many trades the figure is based on. Always shown. */
  readonly trades: number;
  readonly threshold?: number;
  readonly children: ReactNode;
  readonly className?: string;
}

/**
 * Wraps a statistic with its trade count. Under the threshold the figure is greyed and
 * explains itself, so a 100% win rate on two trades cannot pass as a finding.
 */
export function SampleSized({ trades, threshold = SMALL_SAMPLE, children, className }: SampleSizedProps) {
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

  return (
    <Tooltip>
      <TooltipTrigger
        className={cn(
          "inline-flex cursor-help flex-wrap items-baseline gap-2 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        {/* Greyed by colour, not opacity, so the text keeps its contrast; marked in words too. */}
        <span className="text-muted-foreground underline decoration-dotted underline-offset-4 **:text-muted-foreground">
          {children}
        </span>
        {count}
        <span className="type-micro rounded-sm bg-raised px-1.5 whitespace-nowrap text-muted-foreground">Low sample</span>
      </TooltipTrigger>
      <TooltipContent>
        Fewer than {threshold} trades. Too few to draw a conclusion.
      </TooltipContent>
    </Tooltip>
  );
}
