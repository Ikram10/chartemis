"use client";

import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/utils";
import { unitFor, type Unit } from "@/lib/view-mode";
import { resultOf } from "@/components/result-badge";
import { chartTheme, niceAxis, rAxis, stepOf } from "./chart-theme";
import { huntLineEnd } from "./hunt-line-end";

const R_UNIT = unitFor("r");

export interface CumulativePoint {
  readonly day: string;
  /** Net R of the trade closed on this point. */
  readonly r: number;
  /** Running total, in the unit shown. */
  readonly cumulative: number;
  /** The trade's result in the unit shown; defaults to `r`. */
  readonly value?: number;
}

interface TooltipProps {
  readonly active?: boolean;
  readonly payload?: readonly { readonly payload: CumulativePoint }[];
  readonly unit?: Unit;
}

function CumulativeTooltip({ active, payload, unit = R_UNIT }: TooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  // Breakeven (±0.1R) is neutral, never a loss: the colour follows the result, not the sign.
  const tone = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" }[resultOf(point.r)];

  return (
    <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
      <p className="type-micro text-muted-foreground">{point.day}</p>
      <p className="type-card-title tabular-nums">{unit.full(point.cumulative)}</p>
      <p className={`type-label tabular-nums ${tone}`}>Trade {unit.full(point.value ?? point.r)}</p>
    </div>
  );
}

/**
 * Cumulative net result over time: the brass hunt line with a fading area and the arrowhead at its end.
 * It draws in once, left to right, and the arrowhead settles (`hunt-draw`, design refresh Phase 4).
 */
export function CumulativeRChart({
  data,
  unit = R_UNIT,
  className,
  premium = false,
}: {
  data: readonly CumulativePoint[];
  unit?: Unit;
  className?: string;
  /** Opt-in V4B premium Dashboard styling: 2px brass curve, 8% fading tint, explicit zero baseline, 12px ticks. */
  premium?: boolean;
}) {
  const gradientId = useId();
  const { colors, axis } = chartTheme;
  const values = data.map((p) => p.cumulative);
  const yAxis = unit.mode === "r" || unit.mode === "privacy" ? rAxis(values) : niceAxis(values);
  const fontSize = premium ? 12 : axis.fontSize;

  return (
    <div
      data-chart-style={premium ? "v4b" : undefined}
      className={cn("hunt-draw", className ?? "h-[260px]")}
      role="img"
      aria-label={`Cumulative ${unit.netName}, ending at ${unit.full(data.at(-1)?.cumulative ?? 0)}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={[...data]} margin={premium ? { top: 10, right: 12, bottom: 2, left: 0 } : chartTheme.margin}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colors.cumulative} stopOpacity={premium ? 0.08 : chartTheme.area.topOpacity} />
              <stop offset="100%" stopColor={colors.cumulative} stopOpacity={chartTheme.area.bottomOpacity} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={colors.grid} />
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={{ fill: colors.axis, fontSize }}
            minTickGap={premium ? 28 : 24}
          />
          <YAxis
            interval={0}
            width={premium ? 56 : 52}
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={{ fill: colors.axis, fontSize }}
            tickFormatter={(v: number) => unit.tick(v, stepOf(yAxis.ticks))}
            domain={yAxis.domain}
            ticks={yAxis.ticks}
          />
          <ReferenceLine
            y={0}
            stroke={premium ? colors.axis : colors.cursor}
            strokeOpacity={premium ? 0.55 : undefined}
            strokeWidth={premium ? 1 : undefined}
            strokeDasharray={premium ? undefined : "2 4"}
          />
          <Tooltip content={<CumulativeTooltip unit={unit} />} cursor={{ stroke: colors.cursor, strokeWidth: 1 }} />
          <Area
            type="linear"
            dataKey="cumulative"
            stroke={colors.cumulative}
            strokeWidth={premium ? 2 : chartTheme.huntLine.strokeWidth}
            fill={`url(#${gradientId})`}
            className="hunt-line"
            dot={huntLineEnd(colors.cumulative, colors.surface)}
            activeDot={{ r: 4, fill: colors.cumulative, stroke: colors.surface, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
