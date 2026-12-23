"use client";

import { useEffect, useId, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
  usePlotArea,
  useXAxisScale,
  useYAxisScale,
} from "recharts";
import { resultOf } from "@/components/result-badge";
import { cn } from "@/lib/utils";
import { unitFor, type Unit } from "@/lib/view-mode";
import { chartTheme, niceAxis, rAxis, stepOf } from "./chart-theme";

const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const premiumTick = { fill: colors.axis, fontSize: 12 };
const R_UNIT = unitFor("r");

/** Even gridlines in the unit shown: 1R / 2R steps for R, 1-2-5 steps for $, % and pips. */
export function axisFor(unit: Unit, values: readonly number[]) {
  return unit.mode === "r" || unit.mode === "privacy" ? rAxis(values) : niceAxis(values);
}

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
  readonly unit?: Unit;
}

/* ---------------------------------- Daily net bars ---------------------------------- */

export interface DailyPoint {
  readonly day: string;
  /** Net R: decides win, loss or breakeven whatever the unit shown. */
  readonly r: number;
  readonly trades: number;
  /** The amount in the unit shown; defaults to `r`. */
  readonly value?: number;
  /** No figure in the unit shown (no trades with R, say): the slot stays, with no bar and no 0. */
  readonly missing?: string;
  /** The day's result decided on its account's band; defaults to ±0.1R on `r`. */
  readonly result?: "win" | "loss" | "breakeven";
}

function DailyTip({ active, payload, unit = R_UNIT }: TipProps<DailyPoint>) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  if (p.trades === 0) {
    return (
      <TooltipCard eyebrow={p.day}>
        <p className="type-label text-muted-foreground">No trades</p>
      </TooltipCard>
    );
  }
  return (
    <TooltipCard eyebrow={p.day}>
      {p.missing ? (
        <p className="type-card-title tabular-nums text-muted-foreground">— {p.missing}</p>
      ) : (
        <p className={`type-card-title tabular-nums ${TONE_CLASS[p.result ?? resultOf(p.r)]}`}>{unit.full(p.value ?? p.r)}</p>
      )}
      <p className="type-label text-muted-foreground tabular-nums">
        {p.trades} {p.trades === 1 ? "trade" : "trades"}
      </p>
    </TooltipCard>
  );
}

/**
 * Net result per day: laurel above zero, terracotta below, muted inside the breakeven band.
 * Losses hang from a firmer zero line, and the best and worst days carry their figure
 * (design refresh Phase 3, Ikram 8 Dec 2026).
 */
export function DailyRBars({
  data,
  unit = R_UNIT,
  className,
  allTicks = false,
  premium = false,
}: {
  data: readonly DailyPoint[];
  unit?: Unit;
  className?: string;
  /** Label every day (a week's five days) instead of thinning the labels to fit. */
  allTicks?: boolean;
  /** Opt-in V4B premium Dashboard styling: 12px ticks, generous vertical clearance for extreme labels. */
  premium?: boolean;
}) {
  // A day without trades keeps its slot on the axis but draws no bar.
  const points = data.map((p) => ({ ...p, plotted: p.trades === 0 || p.missing ? null : (p.value ?? p.r) }));
  const { best, worst } = extremes(points);
  const byDay = new Map(points.map((p) => [p.day, p]));
  const bestDay = best === null ? null : points[best]!.day;
  const worstDay = worst === null ? null : points[worst]!.day;
  const yAxis = roomBelow(
    axisFor(unit, points.flatMap((p) => (p.plotted === null ? [] : [p.plotted]))),
    worst === null ? null : points[worst]!.plotted,
  );
  const activeTick = premium ? premiumTick : tick;
  return (
    <div
      data-chart-style={premium ? "v4b" : undefined}
      className={className ?? "h-[220px]"}
      role="img"
      aria-label={`Daily ${unit.netName} for ${data.filter((p) => p.trades > 0).length} trading days`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ ...chartTheme.margin, top: premium ? 20 : 18, bottom: premium ? 4 : 0 }} barCategoryGap="12%">
          <CartesianGrid vertical={false} stroke={colors.grid} />
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={activeTick}
            interval={allTicks ? 0 : "preserveEnd"}
            minTickGap={allTicks ? 0 : premium ? 28 : 24}
          />
          <YAxis
            interval={0}
            width={premium ? 54 : 52}
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={activeTick}
            tickFormatter={(v: number) => unit.tick(v, stepOf(yAxis.ticks))}
            domain={yAxis.domain}
            ticks={yAxis.ticks}
          />
          <Tooltip content={<DailyTip unit={unit} />} cursor={{ fill: colors.grid }} />
          <Bar
            dataKey="plotted"
            // rounded at the free end only; Recharts mirrors this for bars below zero
            radius={[chartTheme.bar.dailyRadius, chartTheme.bar.dailyRadius, 0, 0]}
            minPointSize={3}
            maxBarSize={40}
            isAnimationActive={false}
          >
            {points.map((p) => (
              <Cell key={p.day} fill={TONE[p.result ?? resultOf(p.r)]} />
            ))}
            <LabelList
              dataKey="day"
              content={(props) => (
                <ExtremeLabel
                  {...(props as ExtremeLabelProps)}
                  bestDay={bestDay}
                  worstDay={worstDay}
                  byDay={byDay}
                  unit={unit}
                />
              )}
            />
          </Bar>
          {/* Drawn after the bars, so the zero line sits on top of their roots. */}
          <ReferenceLine y={0} stroke={colors.axis} strokeWidth={1.5} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Index of the best and worst plotted day; the worst only when it is below zero, the best only above. */
export function extremes(points: readonly { readonly plotted: number | null }[]): { best: number | null; worst: number | null } {
  let best: number | null = null;
  let worst: number | null = null;
  points.forEach((p, i) => {
    if (p.plotted === null) return;
    if (p.plotted > 0 && (best === null || p.plotted > points[best]!.plotted!)) best = i;
    if (p.plotted < 0 && (worst === null || p.plotted < points[worst]!.plotted!)) worst = i;
  });
  return { best, worst };
}

/**
 * One more grid step below when the worst day ends on (or within 8% of) the axis floor, so its
 * figure has room under the bar instead of landing in the day labels.
 */
export function roomBelow(
  axis: { domain: [number, number]; ticks: number[] },
  worst: number | null,
): { domain: [number, number]; ticks: number[] } {
  const [min, max] = axis.domain;
  if (worst === null || worst >= 0 || max <= min || (worst - min) / (max - min) >= 0.08) return axis;
  const step = stepOf(axis.ticks);
  const next = Number((min - step).toPrecision(12));
  return { domain: [next, max], ticks: [next, ...axis.ticks] };
}

interface ExtremeLabelProps {
  readonly x?: number | string;
  readonly y?: number | string;
  readonly width?: number | string;
  readonly height?: number | string;
  readonly value?: number | string | null;
  readonly bestDay: string | null;
  readonly worstDay: string | null;
  readonly byDay: ReadonlyMap<string, { readonly plotted: number | null }>;
  readonly unit: Unit;
}

/**
 * The best day's figure above its bar and the worst day's below it; every other bar is unlabelled.
 * Matched by `day` key (from LabelList `dataKey="day"`), never by Recharts's callback `index`,
 * because Recharts omits null bars when numbering `index` (P0-2).
 */
export function ExtremeLabel({ x, y, width, height, value, bestDay, worstDay, byDay, unit }: ExtremeLabelProps) {
  if (typeof value !== "string" || (value !== bestDay && value !== worstDay)) return null;
  const plotted = byDay.get(value)?.plotted;
  if (typeof plotted !== "number") return null;
  const left = Number(x);
  const top = Number(y);
  const h = Number(height);
  const w = Number(width);
  const upper = Math.min(top, top + h);
  const lower = Math.max(top, top + h);
  const isBest = value === bestDay;
  return (
    <text
      x={left + w / 2}
      y={isBest ? upper - 5 : lower + 12}
      textAnchor="middle"
      fill={isBest ? colors.win : colors.loss}
      className="text-[11px] font-semibold tabular-nums"
    >
      {unit.full(plotted)}
    </text>
  );
}

/* -------------------------------------- Drawdown -------------------------------------- */

export interface DrawdownPoint {
  readonly day: string;
  /** Distance below the running peak of the cumulative result, in the unit shown; zero or negative. */
  readonly drawdown: number;
}

function DrawdownTip({ active, payload, unit = R_UNIT }: TipProps<DrawdownPoint>) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <TooltipCard eyebrow={p.day}>
      <p className="type-card-title tabular-nums">{p.drawdown === 0 ? "At the peak" : unit.full(p.drawdown)}</p>
      {p.drawdown === 0 ? null : <p className="type-label text-muted-foreground">below the peak</p>}
    </TooltipCard>
  );
}

/** How far the cumulative result sits below its running peak. Terracotta: it only ever shows loss. */
export function DrawdownChart({
  data,
  unit = R_UNIT,
  className,
  premium = false,
}: {
  data: readonly DrawdownPoint[];
  unit?: Unit;
  className?: string;
  /** Opt-in V4B premium Dashboard styling: clearer curve and zero baseline at narrow card widths. */
  premium?: boolean;
}) {
  const gradientId = useId();
  const deepest = Math.min(0, ...data.map((p) => p.drawdown));
  const yAxis = axisFor(unit, [deepest]);
  const activeTick = premium ? premiumTick : tick;
  return (
    <div data-chart-style={premium ? "v4b" : undefined} className={premium ? "flex flex-1 flex-col gap-2.5" : "flex flex-col gap-3"}>
      <p className="type-label text-muted-foreground">
        Deepest at a close <span className="font-semibold text-foreground tabular-nums">{deepest < 0 ? unit.full(deepest) : "none"}</span>
      </p>
      <div className={className ?? (premium ? "min-h-[200px] flex-1" : "h-[220px]")} role="img" aria-label={`Drawdown from the peak; deepest ${unit.full(deepest)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={[...data]} margin={premium ? { top: 8, right: 8, bottom: 2, left: 0 } : chartTheme.margin}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colors.loss} stopOpacity={premium ? 0.14 : chartTheme.area.topOpacity * 0.45} />
                <stop offset="100%" stopColor={colors.loss} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={colors.grid} />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={activeTick} minTickGap={premium ? 32 : 24} />
            <YAxis
              interval={0}
              width={premium ? 48 : 52}
              tickLine={false}
              axisLine={false}
              tickMargin={axis.tickMargin}
              tick={activeTick}
              tickFormatter={(v: number) => unit.tick(v, stepOf(yAxis.ticks))}
              domain={yAxis.domain}
              ticks={yAxis.ticks}
            />
            {premium ? <ReferenceLine y={0} stroke={colors.axis} strokeOpacity={0.45} strokeWidth={1} /> : null}
            {deepest < 0 ? <ReferenceLine y={deepest} stroke={colors.cursor} strokeDasharray="3 4" /> : null}
            <Tooltip content={<DrawdownTip unit={unit} />} cursor={{ stroke: colors.cursor, strokeWidth: 1 }} />
            <Area
              type="monotone"
              baseValue={0}
              dataKey="drawdown"
              // Quieter than the hunt line (UI upgrade PR 4; smoothed in P2-5): a thinner, softer curve
              // filling down from 0 so drawdown reads as context beside the cumulative curve.
              stroke={colors.loss}
              strokeOpacity={premium ? 0.9 : 0.8}
              strokeWidth={premium ? 1.75 : 1.5}
              fill={`url(#${gradientId})`}
              dot={false}
              activeDot={{ r: 4, fill: colors.loss, stroke: colors.surface, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/* ------------------------------------ Account balance ------------------------------------ */

export interface BalancePoint {
  readonly day: string;
  /** Balance after the day's trades, in the unit shown (a level, so unsigned). */
  readonly balance: number;
}

function BalanceTip({ active, payload, unit = R_UNIT }: TipProps<BalancePoint>) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <TooltipCard eyebrow={p.day}>
      <p className="type-card-title tabular-nums">{unit.full(p.balance)}</p>
    </TooltipCard>
  );
}

/**
 * Account balance after each trade, with the starting balance as a reference line. Moonlight,
 * not gold: gold is for the cumulative line only, and win/loss colours are kept for results.
 */
export function BalanceChart({
  data,
  start,
  unit,
  className,
  premium = false,
}: {
  data: readonly BalancePoint[];
  /** Starting balance in the same unit, drawn as a dashed reference. */
  start: number;
  unit: Unit;
  className?: string;
  /** Opt-in V4B premium Dashboard styling: 12px ticks and wider YAxis room for long currency labels. */
  premium?: boolean;
}) {
  const yAxis = niceAxis([start, ...data.map((p) => p.balance)], { includeZero: false });
  const activeTick = premium ? premiumTick : tick;
  return (
    <div
      data-chart-style={premium ? "v4b" : undefined}
      className={className ?? "h-[220px]"}
      role="img"
      aria-label={`Account balance, ending at ${unit.full(data.at(-1)?.balance ?? start)}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={[...data]} margin={premium ? { top: 8, right: 12, bottom: 2, left: 0 } : chartTheme.margin}>
          <CartesianGrid vertical={false} stroke={colors.grid} />
          <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={activeTick} minTickGap={premium ? 28 : 24} />
          <YAxis
            interval={0}
            width={premium ? 60 : 56}
            tickLine={false}
            axisLine={false}
            tickMargin={axis.tickMargin}
            tick={activeTick}
            tickFormatter={(v: number) => unit.tick(v, stepOf(yAxis.ticks))}
            domain={yAxis.domain}
            ticks={yAxis.ticks}
          />
          <ReferenceLine y={start} stroke={colors.cursor} strokeDasharray="3 4" />
          <Tooltip content={<BalanceTip unit={unit} />} cursor={{ stroke: colors.cursor, strokeWidth: 1 }} />
          <Line
            type="linear"
            dataKey="balance"
            stroke={colors.balance}
            strokeWidth={chartTheme.line.strokeWidth}
            dot={false}
            activeDot={{ r: 4, fill: colors.balance, stroke: colors.surface, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------------------------------- Result scatters ---------------------------------- */

interface ScatterPoint {
  readonly label: string;
  readonly x: number;
  /** Net R: decides the marker, whatever the unit shown. */
  readonly r: number;
  readonly value: number;
}

function ScatterLegend() {
  return (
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
  );
}

function ScatterTip({ active, payload, unit = R_UNIT, xFormat }: TipProps<ScatterPoint> & { xFormat: (x: number) => string }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <TooltipCard eyebrow={`${p.label} · ${xFormat(p.x)}`}>
      <p className={`type-card-title tabular-nums ${TONE_CLASS[resultOf(p.r)]}`}>{unit.full(p.value)}</p>
    </TooltipCard>
  );
}

/** Above this many trades each result's marks are drawn as one shape, so the page stays light; every trade is still drawn. */
const MANY_MARKS = 300;
/** How close the pointer must be to a mark to name it, px. */
const REACH = 12;

interface Pointed {
  readonly point: ScatterPoint;
  readonly x: number;
  readonly y: number;
}

/** The size-70 symbols the chart library draws: a circle, or a diamond for a loss. */
const CIRCLE = Math.sqrt(70 / Math.PI);
const DIAMOND = { x: Math.sqrt((70 * Math.tan(Math.PI / 6)) / 2), y: Math.sqrt(70 / (2 * Math.tan(Math.PI / 6))) };
const mark = (x: number, y: number, loss: boolean) =>
  loss
    ? `M${x.toFixed(1)},${(y - DIAMOND.y).toFixed(1)}l${DIAMOND.x.toFixed(2)},${DIAMOND.y.toFixed(2)}l${(-DIAMOND.x).toFixed(2)},${DIAMOND.y.toFixed(2)}l${(-DIAMOND.x).toFixed(2)},${(-DIAMOND.y).toFixed(2)}z`
    : `M${(x - CIRCLE).toFixed(1)},${y.toFixed(1)}a${CIRCLE.toFixed(2)},${CIRCLE.toFixed(2)} 0 1,0 ${(2 * CIRCLE).toFixed(2)},0a${CIRCLE.toFixed(2)},${CIRCLE.toFixed(2)} 0 1,0 ${(-2 * CIRCLE).toFixed(2)},0`;

/** The trades at either end of each axis. */
function outermost(data: readonly ScatterPoint[]): ScatterPoint[] {
  const by = (of: (p: ScatterPoint) => number) => data.reduce(([lo, hi], p) => [of(p) < of(lo) ? p : lo, of(p) > of(hi) ? p : hi] as const, [data[0]!, data[0]!] as const);
  return [...by((p) => p.x), ...by((p) => p.value)];
}

/** Every trade's mark in three shapes (win, loss, breakeven), naming the trade nearest the pointer. */
function ManyMarks({ groups, pointed, onPoint, inOrderRef }: { /** Every mark placed, earliest along the axis first: what the arrow keys step through. */ inOrderRef: { current: readonly Pointed[] };  groups: readonly { readonly result: "win" | "loss" | "breakeven"; readonly points: readonly ScatterPoint[] }[]; pointed: Pointed | null; onPoint: (p: Pointed | null) => void }) {
  const xOf = useXAxisScale();
  const yOf = useYAxisScale();
  const area = usePlotArea();
  const placed = useMemo(
    () =>
      groups.map(({ result, points }) => {
        const at = points.flatMap((point): Pointed[] => {
          const x = xOf?.(point.x);
          const y = yOf?.(point.value);
          return x === undefined || y === undefined ? [] : [{ point, x, y }];
        });
        return { result, at, path: at.map((p) => mark(p.x, p.y, result === "loss")).join("") };
      }),
    [groups, xOf, yOf],
  );
  useEffect(() => {
    inOrderRef.current = placed.flatMap((g) => g.at).sort((a, b) => a.point.x - b.point.x || a.point.value - b.point.value);
  }, [placed, inOrderRef]);
  if (!area) return null;
  const find = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = area.x + ((e.clientX - box.left) / box.width) * area.width;
    const y = area.y + ((e.clientY - box.top) / box.height) * area.height;
    let best: Pointed | null = null;
    let reach = REACH;
    for (const { at } of placed)
      for (const p of at) {
        const d = Math.hypot(p.x - x, p.y - y);
        // The later mark is drawn on top, so it wins a tie.
        if (d <= reach) {
          reach = d;
          best = p;
        }
      }
    if (best?.point !== pointed?.point) onPoint(best);
  };
  return (
    <g>
      {placed.map(({ result, path }) => (
        <path key={result} data-marks={result} d={path} fill={result === "breakeven" ? colors.surface : TONE[result]} stroke={TONE[result]} strokeWidth={result === "breakeven" ? 2 : 0} />
      ))}
      {pointed ? <circle cx={pointed.x} cy={pointed.y} r={CIRCLE + 3} fill="none" stroke={colors.cursor} strokeWidth={2} /> : null}
      <rect x={area.x} y={area.y} width={area.width} height={area.height} fill="transparent" onPointerMove={find} onPointerDown={find} onPointerLeave={(e) => {
          // A tap leaves as soon as the finger lifts: its trade stays named until the next tap.
          if (e.pointerType === "mouse") onPoint(null);
        }} />
    </g>
  );
}

/**
 * Each trade against its net result. Wins are filled circles, losses are diamonds and
 * breakevens are hollow, so the result does not rest on colour alone.
 */
function ResultScatter({
  data,
  unit,
  xDomain,
  xTicks,
  xFormat,
  xScale = "linear",
  ariaLabel,
  className,
}: {
  data: readonly ScatterPoint[];
  unit: Unit;
  xScale?: "linear" | "sqrt";
  xDomain: [number, number];
  xTicks: number[];
  xFormat: (x: number) => string;
  ariaLabel: string;
  className?: string;
}) {
  const groups = useMemo(
    () => (["win", "loss", "breakeven"] as const).map((result) => ({ result, points: data.filter((p) => resultOf(p.r) === result) })),
    [data],
  );
  const [pointed, setPointed] = useState<Pointed | null>(null);
  // Other trades or another unit: the named trade may be gone, or have moved.
  const [shownFor, setShownFor] = useState({ data, unit });
  if (shownFor.data !== data || shownFor.unit !== unit) {
    setShownFor({ data, unit });
    setPointed(null);
  }
  const many = data.length > MANY_MARKS;
  const yAxis = axisFor(unit, data.map((p) => p.value));
  // Past MANY_MARKS the chart has no marks of its own to tab to: the plot is one stop, and the keys below
  // step through its trades, each read out (Codex, #269).
  const inOrderRef = useRef<readonly Pointed[]>([]);
  const hintId = useId();
  const step = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = inOrderRef.current;
    if (!all.length) return;
    const at = pointed ? all.findIndex((p) => p.point === pointed.point) : -1;
    const jump = Math.max(1, Math.round(all.length / 10));
    const to = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, PageDown: at + jump, PageUp: at - jump, Home: 0, End: all.length - 1 }[e.key];
    if (e.key === "Escape") setPointed(null);
    if (to === undefined) return;
    e.preventDefault();
    setPointed(all[Math.min(all.length - 1, Math.max(0, to))]!);
  };
  const keys = many
    ? {
        role: "application",
        "aria-roledescription": "chart",
        "aria-describedby": hintId,
        tabIndex: 0,
        onKeyDown: step,
        onFocus: (e: FocusEvent<HTMLDivElement>) => {
          if (e.currentTarget.matches(":focus-visible")) setPointed((p) => p ?? inOrderRef.current[0] ?? null);
        },
        onBlur: () => setPointed(null),
      }
    : { role: "img" };

  return (
    <div className="flex flex-col gap-3">
      <ScatterLegend />
      {many ? (
        <>
          <span id={hintId} className="sr-only">
            Arrow keys step through the trades, Page Up and Page Down jump, Home and End go to the first and last.
          </span>
          <span aria-live="polite" className="sr-only">
            {pointed ? `${pointed.point.label}, ${xFormat(pointed.point.x)}, ${unit.full(pointed.point.value)}` : ""}
          </span>
        </>
      ) : null}
      <div className={cn("relative rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring", className ?? "h-[220px]")} {...keys} aria-label={ariaLabel}>
        <ResponsiveContainer width="100%" height="100%" onResize={() => setPointed(null)}>
          {/* One shape per result: the plot around it takes the keys. */}
          <ScatterChart margin={chartTheme.margin} {...(many ? { accessibilityLayer: false, tabIndex: -1 } : {})}>
            <CartesianGrid stroke={colors.grid} />
            <XAxis
              type="number"
              dataKey="x"
              scale={xScale}
              domain={xDomain}
              ticks={xTicks}
              tickFormatter={xFormat}
              tickLine={false}
              axisLine={false}
              tickMargin={axis.tickMargin}
              tick={tick}
            />
            <YAxis
              interval={0}
              type="number"
              dataKey="value"
              width={52}
              tickLine={false}
              axisLine={false}
              tickMargin={axis.tickMargin}
              tick={tick}
              tickFormatter={(v: number) => unit.tick(v, stepOf(yAxis.ticks))}
              domain={yAxis.domain}
              ticks={yAxis.ticks}
            />
            <ZAxis range={[70, 70]} />
            <ReferenceLine y={0} stroke={colors.cursor} />
            {many ? null : <Tooltip content={<ScatterTip unit={unit} xFormat={xFormat} />} cursor={{ stroke: colors.cursor, strokeWidth: 1 }} />}
            {/* The axes need a series: the outermost trades, unseen, give the same ranges as every trade would. */}
            {many ? <Scatter data={outermost(data)} shape={() => <g />} isAnimationActive={false} /> : null}
            {many ? <ManyMarks inOrderRef={inOrderRef} groups={groups} pointed={pointed} onPoint={setPointed} /> : groups.map(({ result, points }) => (
              <Scatter
                key={result}
                name={result}
                data={[...points]}
                shape={result === "loss" ? "diamond" : "circle"}
                fill={result === "breakeven" ? colors.surface : TONE[result]}
                stroke={TONE[result]}
                strokeWidth={result === "breakeven" ? 2 : 0}
                isAnimationActive={false}
              />
            ))}
          </ScatterChart>
        </ResponsiveContainer>
        {many && pointed ? (
          <div
            className="pointer-events-none absolute z-10 w-max"
            style={{ left: pointed.x, top: pointed.y, transform: `translate(${pointed.point.x > (xDomain[0] + xDomain[1]) / 2 ? "calc(-100% - 12px)" : "12px"}, -50%)` }}
          >
            <ScatterTip active payload={[{ payload: pointed.point }]} unit={unit} xFormat={xFormat} />
          </div>
        ) : null}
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
  /** The amount in the unit shown; defaults to `r`. */
  readonly value?: number;
}

const clock = (hour: number) => {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

/** Each trade by open time against its net result. */
export function TradeTimeScatter({ data, unit = R_UNIT, className }: { data: readonly TimePoint[]; unit?: Unit; className?: string }) {
  // The hour range comes from the data (whole hours, at least four wide), never from a fixed window.
  const hours = data.map((p) => p.hour);
  const from = hours.length ? Math.floor(Math.min(...hours)) : 0;
  const to = Math.max(from + 4, hours.length ? Math.ceil(Math.max(...hours)) : 24);
  return (
    <ResultScatter
      data={data.map((p) => ({ label: p.label, x: p.hour, r: p.r, value: p.value ?? p.r }))}
      unit={unit}
      xDomain={[from, to]}
      xTicks={Array.from({ length: to - from + 1 }, (_, i) => from + i)}
      xFormat={(h) => (Number.isInteger(h) ? `${String(h).padStart(2, "0")}:00` : clock(h))}
      ariaLabel={`${unit.netName} by open time for ${data.length} trades`}
      className={className}
    />
  );
}

/* -------------------------------- Trade duration scatter -------------------------------- */

export interface DurationPoint {
  readonly label: string;
  /** Minutes from open to the last exit. */
  readonly minutes: number;
  readonly r: number;
  readonly value?: number;
}

const duration = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
};

/** Duration ticks on a square-root axis, so short trades spread out instead of piling up at 0. */
const DURATION_TICKS = [0, 5, 15, 30, 60, 120, 240, 480] as const;

/** Each trade by how long it was open against its net result. */
export function TradeDurationScatter({
  data,
  unit = R_UNIT,
  className,
}: {
  data: readonly DurationPoint[];
  unit?: Unit;
  className?: string;
}) {
  const longest = Math.max(30, ...data.map((p) => p.minutes));
  const to = DURATION_TICKS.find((t) => t >= longest) ?? longest;
  return (
    <ResultScatter
      data={data.map((p) => ({ label: p.label, x: p.minutes, r: p.r, value: p.value ?? p.r }))}
      unit={unit}
      xScale="sqrt"
      xDomain={[0, to]}
      xTicks={DURATION_TICKS.filter((t) => t <= to)}
      xFormat={duration}
      ariaLabel={`${unit.netName} by trade duration for ${data.length} trades`}
      className={className}
    />
  );
}
