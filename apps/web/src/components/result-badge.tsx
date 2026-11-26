import { DEFAULT_BREAKEVEN_R, tradeResult, type TradeResult } from "@chartemis/core";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { formatR } from "@/lib/format";
import { cn } from "@/lib/utils";

export type { TradeResult };

/** Win, loss or breakeven from net R. Breakeven is within ±threshold R (default ±0.1R, per account). */
export function resultOf(r: number, breakevenR: number = DEFAULT_BREAKEVEN_R): TradeResult {
  // A number always has a result; core returns null only for a trade with no R.
  return tradeResult(r, breakevenR)!;
}

const STYLES: Record<TradeResult, { label: string; className: string; Icon: typeof Minus }> = {
  win: {
    label: "Win",
    className: "text-laurel bg-[color-mix(in_srgb,var(--color-laurel)_var(--tint-strength),transparent)]",
    Icon: TrendingUp,
  },
  loss: {
    label: "Loss",
    className: "text-terracotta bg-[color-mix(in_srgb,var(--color-terracotta)_var(--tint-strength),transparent)]",
    Icon: TrendingDown,
  },
  breakeven: {
    label: "BE",
    className: "text-muted-foreground bg-[color-mix(in_srgb,var(--color-muted-foreground)_var(--tint-strength),transparent)]",
    Icon: Minus,
  },
};

export interface ResultBadgeProps {
  /** Net R, after commission and swap. */
  readonly r: number;
  readonly breakevenR?: number;
  /** Show the R value beside the label. */
  readonly showR?: boolean;
  /** "Breakeven" in full instead of "BE", where there is room. */
  readonly fullLabel?: boolean;
  readonly className?: string;
}

/**
 * Result chip. Never colour alone: every state has an icon, a word and a signed R value.
 * A rule-following loss is terracotta; crimson is reserved for rule breaks.
 */
export function ResultBadge({ r, breakevenR, showR = true, fullLabel = false, className }: ResultBadgeProps) {
  const result = resultOf(r, breakevenR);
  const { label, className: tone, Icon } = STYLES[result];

  return (
    <span
      data-result={result}
      className={cn("type-label inline-flex h-6 items-center gap-1.5 rounded-sm px-2 whitespace-nowrap", tone, className)}
    >
      <Icon aria-hidden strokeWidth={2} className="size-3.5" />
      <span>{fullLabel && result === "breakeven" ? "Breakeven" : label}</span>
      {showR ? <span className="tabular-nums">{formatR(r)}</span> : null}
    </span>
  );
}
