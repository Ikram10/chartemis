"use client";

import { useId, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { resultOf } from "@/components/result-badge";
import { formatR } from "@/lib/format";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { chartTheme } from "./chart-theme";

const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const rTick = (value: number) => `${value}R`;

const TONE = { win: colors.win, loss: colors.loss, breakeven: colors.axis } as const;
const TONE_CLASS = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;

function TooltipCard({ eyebrow, children }: { eyebrow: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
      <p className="type-micro text-muted-foreground">{eyebrow}</p>
      {children}
    </div>
  );
}

interface TipProps<T> {
  readonly active?: boolean;
  readonly payload?: readonly { readonly payload: T }[];
}

/* ---------------------------------- Daily net R bars ---------------------------------- */

export interface DailyPoint {
  readonly day: string;
  readonly r: number;
  readonly trades: number;
}

function DailyTip({ active, payload }: TipProps<DailyPoint>) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <TooltipCard eyebrow={p.day}>
      <p className={`type-card-title tabular-nums ${TONE_CLASS[resultOf(p.r)]}`}>{formatR(p.r)}</p>
      <p className="type-label text-muted-foreground tabular-nums">
        {p.trades} {p.trades === 1 ? "trade" : "trades"}
      </p>
    </TooltipCard>
  );
}

/** Net R per day: laurel above zero, terracotta below, muted inside the breakeven band. */
export function DailyRBars({ data, className }: { data: readonly DailyPoint[]; className?: string }) {
  const reducedMotion = useReducedMotion();
  return (
    <div className={className ?? "h-[220px]"} role="img" aria-label={`Net R per day for ${data.length} trading days`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={[...data]} margin={chartTheme.margin} barCategoryGap={chartTheme.bar.gap * 4}>
          <CartesianGrid vertical={false} stroke={colors.grid} />
          <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} minTickGap={16} />
          <YAxis width={44} tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} tickFormatter={rTick} />
          <ReferenceLine y={0} stroke={colors.cursor} />
          <Tooltip content={<DailyTip />} cursor={{ fill: colors.grid }} />
          <Bar
            dataKey="r"
            radius={chartTheme.bar.radius}
            maxBarSize={28}
            isAnimationActive={!reducedMotion}
            animationDuration={chartTheme.drawInMs}
          >
            {data.map((p) => (
              <Cell key={p.day} fill={TONE[resultOf(p.r)]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* -------------------------------------- Drawdown -------------------------------------- */

export interface DrawdownPoint {
  readonly day: string;
  /** Distance below the running peak of cumulative net R; zero or negative. */
  readonly drawdown: number;
}

function DrawdownTip({ active, payload }: TipProps<DrawdownPoint>) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <TooltipCard eyebrow={p.day}>
      <p className="type-card-title tabular-nums">{p.drawdown === 0 ? "At the peak" : formatR(p.drawdown)}</p>
      {p.drawdown === 0 ? null : <p className="type-label text-muted-foreground">below the peak</p>}
    </TooltipCard>
  );
}

/** How far cumulative net R sits below its running peak. Terracotta: it only ever shows loss. */
export function DrawdownChart({ data, className }: { data: readonly DrawdownPoint[]; className?: string }) {
  const gradientId = useId();
  const reducedMotion = useReducedMotion();
  const deepest = Math.min(0, ...data.map((p) => p.drawdown));
  return (
    <div className={className ?? "h-[220px]"} role="img" aria-label={`Drawdown from the peak; deepest ${formatR(deepest)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={[...data]} margin={chartTheme.margin}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colors.loss} stopOpacity={0} />
              <stop offset="100%" stopColor={colors.loss} stopOpacity={chartTheme.area.topOpacity} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={colors.grid} />
          <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} minTickGap={24} />
          <YAxis width={48} tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} tickFormatter={rTick} allowDecimals={false} domain={[Math.floor(deepest), 0]} />
          <Tooltip content={<DrawdownTip />} cursor={{ stroke: colors.cursor, strokeWidth: 1 }} />
          <Area
            type="linear"
            dataKey="drawdown"
            stroke={colors.loss}
            strokeWidth={chartTheme.line.strokeWidth}
            fill={`url(#${gradientId})`}
            dot={false}
            activeDot={{ r: 4, fill: colors.loss, stroke: colors.surface, strokeWidth: 2 }}
            isAnimationActive={!reducedMotion}
            animationDuration={chartTheme.drawInMs}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------------------------------- Trade time scatter ---------------------------------- */

export interface TimePoint {
  readonly label: string;
  /** Open time as hours since midnight, UK time (8.5 = 08:30). */
  readonly hour: number;
  readonly r: number;
}

const clock = (hour: number) => {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

function TimeTip({ active, payload }: TipProps<TimePoint>) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <TooltipCard eyebrow={`${p.label} · ${clock(p.hour)}`}>
      <p className={`type-card-title tabular-nums ${TONE_CLASS[resultOf(p.r)]}`}>{formatR(p.r)}</p>
    </TooltipCard>
  );
}

/**
 * Each trade by open time against net R. Wins are filled circles, losses are diamonds and
 * breakevens are hollow, so the result does not rest on colour alone.
 */
export function TradeTimeScatter({ data, className }: { data: readonly TimePoint[]; className?: string }) {
  const reducedMotion = useReducedMotion();
  const groups = (["win", "loss", "breakeven"] as const).map((result) => ({
    result,
    points: data.filter((p) => resultOf(p.r) === result),
  }));
  return (
    <div className={className ?? "h-[220px]"} role="img" aria-label={`Net R by open time for ${data.length} trades`}>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={chartTheme.margin}>
          <CartesianGrid stroke={colors.grid} />
          <XAxis
            type="number"
            dataKey="hour"
            domain={[7, 16]}
            ticks={[7, 8, 9, 10, 11, 12, 13, 14, 15, 16]}
            tickFormatter={(h: number) => `${String(h).padStart(2, "0")}:00`}
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={tick}
          />
          <YAxis type="number" dataKey="r" width={44} tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} tickFormatter={rTick} />
          <ZAxis range={[70, 70]} />
          <ReferenceLine y={0} stroke={colors.cursor} />
          <Tooltip content={<TimeTip />} cursor={{ stroke: colors.cursor, strokeWidth: 1 }} />
          {groups.map(({ result, points }) => (
            <Scatter
              key={result}
              name={result}
              data={[...points]}
              shape={result === "loss" ? "diamond" : "circle"}
              fill={result === "breakeven" ? colors.surface : TONE[result]}
              stroke={TONE[result]}
              strokeWidth={result === "breakeven" ? 2 : 0}
              isAnimationActive={!reducedMotion}
              animationDuration={chartTheme.drawInMs}
            />
          ))}
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
