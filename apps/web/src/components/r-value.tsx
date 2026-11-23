import type { RResult } from "@chartemis/core";
import { formatR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { NoStopFlag } from "./flags";
import { resultOf } from "./result-badge";

export interface RValueProps {
  /** Net R, or the result of `computeR` (so a missing stop shows its reason). */
  readonly value: number | RResult;
  readonly breakevenR?: number;
  readonly className?: string;
}

/**
 * A signed R figure. Laurel for a win, terracotta for a loss, muted inside the breakeven band.
 * When `computeR` could not produce R, the reason is shown instead of a blank.
 */
export function RValue({ value, breakevenR, className }: RValueProps) {
  if (typeof value !== "number") {
    if (value.kind === "no-stop") return <NoStopFlag className={className} />;
    if (value.kind === "invalid-stop") return <NoStopFlag reason={value.reason} className={className} />;
  }
  const r = typeof value === "number" ? value : value.r;
  const result = resultOf(r, breakevenR);
  const tone = result === "win" ? "text-laurel" : result === "loss" ? "text-terracotta" : "text-muted-foreground";

  return <span className={cn("font-medium tabular-nums", tone, className)}>{formatR(r)}</span>;
}
