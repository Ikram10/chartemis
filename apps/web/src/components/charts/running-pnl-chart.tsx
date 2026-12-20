"use client";

import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Unit } from "@/lib/view-mode";
import { chartTheme, stepOf } from "./chart-theme";
import { axisFor } from "./series-charts";

const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const premiumTick = { fill: colors.axis, fontSize: 12 };

export interface RunningPnlPoint {
  /** "HH:MM" or "HH:MM:SS", UK. */
  readonly time: string;
  readonly label: string;
  /** Open plus realised result at this moment, in the unit shown. */
  readonly value: number;
}

const seconds = (time: string) => {
  const [h = 0, m = 0, s = 0] = time.split(":").map(Number);
  return h * 3600 + m * 60 + s;
};
const clock = (sec: number) => `${String(Math.floor(sec / 3600)).padStart(2, "0")}:${String(Math.floor((sec % 3600) / 60)).padStart(2, "0")}`;

function Tip({ active, payload, unit }: { active?: boolean; payload?: readonly { payload: RunningPnlPoint & { x: number } }[]; unit: Unit }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
      <p className="type-micro text-muted-foreground">
        {p.label} · {p.time}
      </p>
      <p className="type-card-title tabular-nums">{unit.full(p.value)}</p>
    </div>
  );
}

/**
 * Running P&L from the fills alone (design-direction §2.4, §3). Until price data arrives in
 * Phase 4 only the points the fills fix are known: entry (minus costs), each exit fill and the
 * close (the net). They are joined by a dashed line, never a drawn minute path. Terracotta below
 * zero, laurel above, on one area split at the zero line.
 */
export function RunningPnlChart({
  points,
  unit,
  className,
  result,
  premium = false,
}: {
  points: readonly RunningPnlPoint[];
  unit: Unit;
  className?: string;
  result?: "win" | "loss" | "breakeven" | null;
  /** Opt-in S2B premium Trades Day styling: 12px ticks, restrained gridlines, crisp zero baseline, non-overlapping timestamps. */
  premium?: boolean;
}) {
  const id = useId();
  const data = points.map((p) => ({ ...p, x: seconds(p.time) }));
  const yAxis = axisFor(unit, [0, ...data.map((p) => p.value)]);
  // Gradients use each shape's own bounding box: the area spans zero and every value, the line
  // only its values. `zeroIn` is where zero sits in that box, top = 0.
  const values = data.map((p) => p.value);
  const zeroIn = (lo: number, hi: number) => (hi === lo ? (hi > 0 ? 1 : 0) : Math.min(1, Math.max(0, hi / (hi - lo))));
  const zeroAt = zeroIn(Math.min(0, ...values), Math.max(0, ...values));
  const zeroOnLine = zeroIn(Math.min(...values), Math.max(...values));
  // A breakeven result (inside the account's band) draws neutral, like a flat line.
  const flat = Math.min(...values) === Math.max(...values) || result === "breakeven";
  const first = data[0]!;
  const last = data.at(-1)!;

  return (
    <div
      className={className ?? "h-[260px]"}
      role="img"
      aria-label={`Running result from ${unit.full(first.value)} at entry to ${unit.full(last.value)} at the close; only the fill points are known until price data`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ ...chartTheme.margin, top: 14 }}>
          <defs>
            <linearGradient id={`${id}-stroke`} x1="0" y1="0" x2="0" y2="1">
              <stop offset={zeroOnLine} stopColor={colors.win} />
              <stop offset={zeroOnLine} stopColor={colors.loss} />
            </linearGradient>
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset={0} stopColor={colors.win} stopOpacity={chartTheme.area.topOpacity} />
              <stop offset={zeroAt} stopColor={colors.win} stopOpacity={0} />
              <stop offset={zeroAt} stopColor={colors.loss} stopOpacity={0} />
              <stop offset={1} stopColor={colors.loss} stopOpacity={chartTheme.area.topOpacity} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={colors.grid} strokeOpacity={premium ? 0.6 : 1} />
          <XAxis
            type="number"
            dataKey="x"
            domain={[first.x, last.x]}
            ticks={data.map((p) => p.x)}
            tickFormatter={clock}
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={premium ? premiumTick : tick}
            interval={premium ? "preserveStartEnd" : undefined}
            minTickGap={premium ? 32 : undefined}
            padding={premium ? { left: 8, right: 8 } : undefined}
          />
          <YAxis
            width={60}
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={premium ? premiumTick : tick}
            tickFormatter={(v: number) => unit.tick(v, stepOf(yAxis.ticks))}
            domain={yAxis.domain}
            ticks={yAxis.ticks}
          />
          <ReferenceLine y={0} stroke={colors.cursor} strokeWidth={premium ? 1.25 : 1} />
          <Tooltip content={<Tip unit={unit} />} cursor={{ stroke: colors.cursor, strokeWidth: 1 }} />
          <Area
            type="linear"
            dataKey="value"
            baseValue={0}
            // A flat line has a zero-height box, so a gradient stroke would not paint.
            stroke={flat ? colors.axis : `url(#${id}-stroke)`}
            strokeWidth={chartTheme.line.strokeWidth}
            strokeDasharray="6 5"
            fill={`url(#${id}-fill)`}
            // Markers are solid circles in their own result colour: they must not inherit the line's dashes or split gradient.
            dot={({ cx, cy, index, payload }: { cx?: number; cy?: number; index?: number; payload?: { value: number } }) => {
              if (cx === undefined || cy === undefined) return <g key={index} />;
              const value = payload?.value ?? 0;
              const stroke = flat || value === 0 ? colors.axis : value > 0 ? colors.win : colors.loss;
              return <circle key={index} cx={cx} cy={cy} r={4} fill={colors.surface} stroke={stroke} strokeWidth={2} strokeDasharray="none" />;
            }}
            activeDot={{ r: 5, stroke: colors.surface, strokeWidth: 2, strokeDasharray: "none" }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** A small inline version for the Stats tab (no axes). */
export function RunningPnlSparkline({ points, className }: { points: readonly RunningPnlPoint[]; className?: string }) {
  const id = useId();
  const data = points.map((p) => ({ ...p, x: seconds(p.time) }));
  const values = data.map((p) => p.value);
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  // The line's own bounding box spans only its values.
  const vLo = Math.min(...values);
  const vHi = Math.max(...values);
  const zeroAt = vHi === vLo ? (vHi > 0 ? 1 : 0) : Math.min(1, Math.max(0, vHi / (vHi - vLo)));
  return (
    <div className={className ?? "h-8 w-32"} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }} accessibilityLayer={false} tabIndex={-1}>
          <defs>
            <linearGradient id={`${id}-s`} x1="0" y1="0" x2="0" y2="1">
              <stop offset={zeroAt} stopColor={colors.win} />
              <stop offset={zeroAt} stopColor={colors.loss} />
            </linearGradient>
          </defs>
          <XAxis type="number" dataKey="x" domain={["dataMin", "dataMax"]} hide />
          <YAxis domain={[lo, hi]} hide />
          <ReferenceLine y={0} stroke={colors.cursor} />
          <Area type="linear" dataKey="value" baseValue={0} stroke={vHi === vLo ? colors.axis : `url(#${id}-s)`} strokeWidth={1.5} strokeDasharray="4 3" fill="none" dot={false} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
