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
const MINUS = "\u2212";
/** Axis label in R with a true minus sign, like every other R figure. */
const rTick = (value: number) => `${value < 0 ? MINUS : ""}${Math.abs(value)}R`;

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
        <BarChart data={[...data]} margin={chartTheme.margin} barCategoryGap="12%">
          <CartesianGrid vertical={false} stroke={colors.grid} />
          <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} minTickGap={16} />
          <YAxis
            width={44}
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={tick}
            tickFormatter={rTick}
            allowDecimals={false}
            domain={[(min: number) => Math.floor(Math.min(0, min)), (max: number) => Math.ceil(Math.max(0, max))]}
          />
          <ReferenceLine y={0} stroke={colors.cursor} />
          <Tooltip content={<DailyTip />} cursor={{ fill: colors.grid }} />
          <Bar
            dataKey="r"
            // rounded at the free end only; Recharts mirrors this for bars below zero
            radius={[chartTheme.bar.radius, chartTheme.bar.radius, 0, 0]}
            minPointSize={3}
            maxBarSize={40}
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
    <div className="flex flex-col gap-3">
      <p className="type-label text-muted-foreground">
        Deepest <span className="font-semibold text-foreground tabular-nums">{deepest < 0 ? formatR(deepest) : "none"}</span>
      </p>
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
          <YAxis width={48} tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} tickFormatter={rTick} allowDecimals={false} domain={[Math.floor(deepest) - 1, 0]} />
          {deepest < 0 ? (
            <ReferenceLine
              y={deepest}
              stroke={colors.cursor}
              strokeDasharray="3 4"
            />
          ) : null}
          <Tooltip content={<DrawdownTip />} cursor={{ stroke: colors.cursor, strokeWidth: 1 }} />
          <Area
            type="stepAfter"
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
  // The hour range comes from the data (whole hours, at least four wide), never from a fixed window.
  const hours = data.map((p) => p.hour);
  const from = hours.length ? Math.floor(Math.min(...hours)) : 0;
  const to = Math.max(from + 4, hours.length ? Math.ceil(Math.max(...hours)) : 24);
  const hourTicks = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return (
    <div className="flex flex-col gap-3">
      <ul className="type-label flex gap-4 text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-full bg-laurel" /> Win
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-2 rotate-45 bg-terracotta" /> Loss
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-full ring-2 ring-muted-foreground ring-inset" /> Breakeven
        </li>
      </ul>
      <div className={className ?? "h-[220px]"} role="img" aria-label={`Net R by open time for ${data.length} trades`}>
        <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={chartTheme.margin}>
          <CartesianGrid stroke={colors.grid} />
          <XAxis
            type="number"
            dataKey="hour"
            domain={[from, to]}
            ticks={hourTicks}
            tickFormatter={(h: number) => `${String(h).padStart(2, "0")}:00`}
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={tick}
          />
          <YAxis
            type="number"
            dataKey="r"
            width={44}
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={tick}
            tickFormatter={rTick}
            allowDecimals={false}
            padding={{ top: 12, bottom: 12 }}
          />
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
    </div>
  );
}
