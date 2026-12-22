"use client";

import type { ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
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
  /** Optional secondary figure directly beneath the numeral (e.g. Net $ / % inside the Net R hero card). */
  readonly secondary?: ReactNode;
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
  /** V4A lab preview compact card layout (144px desktop target with natural expansion, no clipping). */
  readonly compact?: boolean;
  /** Where the visual sits in V4A compact mode: beside with stacked fallback (ProfitBeam), or below (WinSplit, TwoBar). */
  readonly visualLayout?: "below" | "beside";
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
  secondary,
  detail,
  visual,
  signed = false,
  result,
  hero = false,
  compact = false,
  visualLayout = "below",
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

  if (compact) {
    const beside = Boolean(visual) && visualLayout === "beside";
    return (
      <section
        aria-label={label}
        data-kpi-card="v4a"
        className={cn("card-surface @container px-[18px] py-3", className)}
      >
        <div
          data-kpi-layout={beside ? "beside" : "below"}
          className={cn(
            "grid grid-cols-1 content-start gap-y-1",
            // Content-box width is ~178px at 1440px (5-across) and ~165px at 1080px: beside at >=172px, stacked fallback below.
            beside && "@[172px]:grid-cols-[minmax(0,1fr)_76px] @[172px]:gap-x-2",
          )}
        >
          <header className="col-span-full flex items-center gap-1.5">
            <h3 className="type-label text-muted-foreground">{label}</h3>
            <InfoTip label={`What is ${label}?`} text={definition} inPage={false} />
          </header>
          <div className="col-start-1 row-start-2 flex min-w-0 flex-col gap-0.5">
            {/* A long figure ("+$104,122.40") steps down to fit its card on one line, never broken in two. */}
            <p
              className={cn(hero ? "type-kpi-hero" : "type-kpi", "whitespace-nowrap", tone)}
              style={{ fontSize: `min(${hero ? 40 : 30}px, ${(100 / (Math.max(formatValue(value).length, 1) * 0.62)).toFixed(2)}cqw)` }}
            >
              {formatValue(value)}
            </p>
            {secondary ? <p className="type-label break-words font-medium tabular-nums text-muted-foreground">{secondary}</p> : null}
          </div>
          {visual ? (
            <div
              data-kpi-visual
              className={cn(
                "flex items-center empty:hidden",
                beside
                  ? "col-start-1 row-start-3 h-11 w-20 justify-start @[172px]:col-start-2 @[172px]:row-start-2 @[172px]:h-[46px] @[172px]:w-[76px] @[172px]:justify-end @[172px]:self-center"
                  : "col-start-1 row-start-3 h-8 w-full justify-start",
              )}
            >
              {visual}
            </div>
          ) : null}
          <p
            className={cn(
              "type-label col-span-full min-h-[18px] break-words text-muted-foreground",
              beside ? "row-start-4 @[172px]:row-start-3" : visual ? "row-start-4" : "row-start-3",
            )}
          >
            {detail}
          </p>
        </div>
      </section>
    );
  }

  return (
    // The card is a container: when it is too narrow for the figure and the picture side by side
    // (a five-across row just past 1440px), the picture drops under the figure instead of spilling out.
    <section className={cn("card-surface @container min-h-[116px] p-5 max-sm:p-4", className)}>
      <div className={cn("grid grid-cols-[minmax(0,1fr)_auto] content-start gap-x-4 gap-y-2", !hero && "max-sm:grid-cols-1 @max-[240px]:grid-cols-1")}>
      <header className="col-span-full flex items-center gap-1.5">
        <h3 className="type-label whitespace-nowrap text-muted-foreground">{label}</h3>
        <InfoTip label={`What is ${label}?`} text={definition} inPage={false} />
      </header>
      {/* The visual has a fixed box centred on the card, so the win split, profit beam and two-bar line up. On a phone it sits under the figure (V1.1 P0-8). */}
      <div className={cn("col-start-2 row-span-2 row-start-2 flex h-[76px] w-24 items-center justify-center self-center empty:hidden", !hero && "max-sm:col-start-1 max-sm:row-span-1 max-sm:row-start-4 max-sm:h-16 max-sm:justify-start @max-[240px]:col-start-1 @max-[240px]:row-span-1 @max-[240px]:row-start-3 @max-[240px]:h-14 @max-[240px]:justify-start")}>{visual}</div>
      <div className="col-start-1 row-start-2 flex flex-col gap-0.5">
        <p className={cn(hero ? "type-kpi-hero" : "type-kpi max-sm:text-2xl", tone)}>{formatValue(value)}</p>
        {secondary ? <p className="type-label font-medium tabular-nums text-muted-foreground">{secondary}</p> : null}
      </div>
      {/* One detail line is always reserved, so every card in a row is the same height. */}
      <p className="type-label col-start-1 row-start-3 @max-[240px]:row-start-4 min-h-[18px] whitespace-nowrap text-muted-foreground max-sm:whitespace-normal">{detail}</p>
      </div>
    </section>
  );
}
