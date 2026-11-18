"use client";

import { Info } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatPercent, formatR, formatRatio } from "@/lib/format";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";

export type StatFormat = "r" | "percent" | "ratio";

const FORMATTERS: Record<StatFormat, (value: number) => string> = {
  r: (value) => formatR(value),
  percent: (value) => formatPercent(value),
  ratio: (value) => formatRatio(value),
};

const COUNT_UP_MS = 600;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

export interface StatWidgetProps {
  readonly label: string;
  readonly value: number;
  /** A named format, or a formatter (memoise it: a new function restarts the count-up). */
  readonly format: StatFormat | ((value: number) => string);
  /** Plain-language definition shown from the (i) button. */
  readonly definition: string;
  /** Small line under the numeral, e.g. "12 trades". */
  readonly detail?: ReactNode;
  /** Small chart at the right of the card (gauge, ring, two-bar), about 96×56. */
  readonly visual?: ReactNode;
  /** Colours the numeral by sign. Only for values where the sign is the message (net R). */
  readonly signed?: boolean;
  /** Colours the numeral by a result decided elsewhere (net R), overriding `signed`. */
  readonly result?: "win" | "loss" | "breakeven";
  /** The screen's one hero numeral (40px `kpi-hero`). */
  readonly hero?: boolean;
  readonly className?: string;
}

/**
 * One KPI: quiet label, large tabular numeral, definition tooltip.
 * The numeral counts up once on first load (600 ms), unless reduced motion is on.
 */
export function StatWidget({
  label,
  value,
  format,
  definition,
  detail,
  visual,
  signed = false,
  result,
  hero = false,
  className,
}: StatWidgetProps) {
  const numeral = useRef<HTMLSpanElement>(null);
  const reducedMotion = useReducedMotion();
  const formatValue = typeof format === "function" ? format : FORMATTERS[format];

  useEffect(() => {
    const node = numeral.current;
    if (!node || reducedMotion) return;

    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const progress = Math.min(1, (now - start) / COUNT_UP_MS);
      node.textContent = formatValue(value * easeOut(progress));
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(frame);
      node.textContent = formatValue(value);
    };
  }, [value, formatValue, reducedMotion]);

  const tone = result
    ? { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" }[result]
    : !signed || value === 0
      ? "text-foreground"
      : value > 0
        ? "text-laurel"
        : "text-terracotta";

  return (
    <section className={cn("card-surface grid min-h-[116px] grid-cols-[1fr_auto] content-start gap-x-4 gap-y-2 p-5", className)}>
      <header className="col-span-2 flex items-center gap-1.5">
        <h3 className="type-label whitespace-nowrap text-muted-foreground">{label}</h3>
        <Tooltip>
          <TooltipTrigger
            aria-label={`What is ${label}?`}
            className="rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Info aria-hidden strokeWidth={1.5} className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent>{definition}</TooltipContent>
        </Tooltip>
      </header>
      {/* The visual has a fixed box centred on the card, so ring, gauge and two-bar line up. */}
      <div className="col-start-2 row-span-2 row-start-2 flex h-[76px] w-24 items-center justify-center self-center empty:hidden">{visual}</div>
      {/* The settled value is in the markup; the count-up only changes what is painted. */}
      <p className={cn(hero ? "type-kpi-hero" : "type-kpi", "col-start-1 row-start-2", tone)}>
        <span ref={numeral} aria-hidden>
          {formatValue(value)}
        </span>
        <span className="sr-only">{formatValue(value)}</span>
      </p>
      {/* One detail line is always reserved, so every card in a row is the same height. */}
      <p className="type-label col-start-1 row-start-3 min-h-[18px] whitespace-nowrap text-muted-foreground">{detail}</p>
    </section>
  );
}
