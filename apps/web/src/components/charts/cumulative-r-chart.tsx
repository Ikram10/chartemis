"use client";

import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatR } from "@/lib/format";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { chartTheme, rAxis } from "./chart-theme";

export interface CumulativePoint {
  readonly day: string;
  /** Net R of the trade closed on this point. */
  readonly r: number;
  /** Running total of net R. */
  readonly cumulative: number;
}

interface TooltipProps {
  readonly active?: boolean;
  readonly payload?: readonly { readonly payload: CumulativePoint }[];
}

function CumulativeTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  const tone = point.r > 0 ? "text-laurel" : point.r < 0 ? "text-terracotta" : "text-muted-foreground";

  return (
    <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
      <p className="type-micro text-muted-foreground">{point.day}</p>
      <p className="type-card-title tabular-nums">{formatR(point.cumulative)}</p>
      <p className={`type-label tabular-nums ${tone}`}>Trade {formatR(point.r)}</p>
    </div>
  );
}

/** Cumulative net R over time: the gold line with a fading area. */
export function CumulativeRChart({ data, className }: { data: readonly CumulativePoint[]; className?: string }) {
  const gradientId = useId();
  const reducedMotion = useReducedMotion();
  const { colors, axis } = chartTheme;
  const yAxis = rAxis(data.map((p) => p.cumulative));

  return (
    <div className={className ?? "h-[260px]"} role="img" aria-label={`Cumulative net R, ending at ${formatR(data.at(-1)?.cumulative ?? 0)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={[...data]} margin={chartTheme.margin}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colors.cumulative} stopOpacity={chartTheme.area.topOpacity} />
              <stop offset="100%" stopColor={colors.cumulative} stopOpacity={chartTheme.area.bottomOpacity} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={colors.grid} />
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={{ fill: colors.axis, fontSize: axis.fontSize }}
            minTickGap={24}
          />
          <YAxis
            width={44}
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={{ fill: colors.axis, fontSize: axis.fontSize }}
            tickFormatter={(value: number) => `${value < 0 ? "−" : ""}${Math.abs(value)}R`}
            domain={yAxis.domain}
            ticks={yAxis.ticks}
          />
          <ReferenceLine y={0} stroke={colors.cursor} strokeDasharray="2 4" />
          <Tooltip content={<CumulativeTooltip />} cursor={{ stroke: colors.cursor, strokeWidth: 1 }} />
          <Area
            type="linear"
            dataKey="cumulative"
            stroke={colors.cumulative}
            strokeWidth={chartTheme.line.strokeWidth}
            fill={`url(#${gradientId})`}
            dot={false}
            activeDot={{ r: 4, fill: colors.cumulative, stroke: colors.surface, strokeWidth: 2 }}
            isAnimationActive={!reducedMotion}
            animationDuration={chartTheme.drawInMs}
            animationEasing="ease-out"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
