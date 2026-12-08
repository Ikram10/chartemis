"use client";

import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatPercent, formatR, formatRatio } from "@/lib/format";
import { cn } from "@/lib/utils";

export type StatFormat = "r" | "percent" | "ratio";

const FORMATTERS: Record<StatFormat, (value: number) => string> = {
  r: (value) => formatR(value),
  percent: (value) => formatPercent(value),
  ratio: (value) => formatRatio(value),
};

export interface StatWidgetProps {
  readonly label: string;
  readonly value: number;
  /** A named format, or a formatter. */
  readonly format: StatFormat | ((value: number) => string);
  /** Plain-language definition shown from the (i) button. */
  readonly definition: string;
  /** Small line under the numeral, e.g. "12 trades". */
  readonly detail?: ReactNode;
  /** Small chart at the right of the card (win split, profit beam, two-bar), about 96×56. */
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
 * The numeral shows its settled value at once: no count-up, since a figure that moves on its own
 * reads wrong at first glance (V1.1 P0-4).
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
  const formatValue = typeof format === "function" ? format : FORMATTERS[format];

  const tone = result
    ? { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" }[result]
    : !signed || value === 0
      ? "text-foreground"
      : value > 0
        ? "text-laurel"
        : "text-terracotta";

  return (
    <section className={cn("card-surface grid min-h-[116px] grid-cols-[1fr_auto] content-start gap-x-4 gap-y-2 p-5 max-sm:p-4", !hero && "max-sm:grid-cols-1", className)}>
      <header className="col-span-full flex items-center gap-1.5">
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
      {/* The visual has a fixed box centred on the card, so the win split, profit beam and two-bar line up. On a phone it sits under the figure (V1.1 P0-8). */}
      <div className={cn("col-start-2 row-span-2 row-start-2 flex h-[76px] w-24 items-center justify-center self-center empty:hidden", !hero && "max-sm:col-start-1 max-sm:row-span-1 max-sm:row-start-4 max-sm:h-16 max-sm:justify-start")}>{visual}</div>
      <p className={cn(hero ? "type-kpi-hero" : "type-kpi max-sm:text-2xl", "col-start-1 row-start-2", tone)}>{formatValue(value)}</p>
      {/* One detail line is always reserved, so every card in a row is the same height. */}
      <p className="type-label col-start-1 row-start-3 min-h-[18px] whitespace-nowrap text-muted-foreground max-sm:whitespace-normal">{detail}</p>
    </section>
  );
}
