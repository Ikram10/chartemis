"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Area, Bar, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme, niceAxis, stepOf } from "@/components/charts/chart-theme";
import { axisFor } from "@/components/charts/series-charts";
import { resultOf } from "@/components/result-badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { roundTo } from "@/lib/format";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { grossStepsLabel, unitIn, type Unit, type ViewMode } from "@/lib/view-mode";
import type { RepPoint } from "@/lib/reports/figures";
import { useReports } from "./reports-context";
import { shownValue, useShownAmountMode } from "./stat-parts";

type Grouping = "day" | "week" | "month";
export type PerformanceMetric = "cumulative" | "net" | "winRate" | "trades" | "profitFactor" | "expectancy" | "avgWinLoss";

/** Metrics offered in the pickers. Amounts follow the view mode; the rest are % , counts or R ratios. */
const PERFORMANCE_METRICS: readonly { id: PerformanceMetric; label: string; kind: "amount" | "percent" | "count" | "ratio" }[] = [
  { id: "cumulative", label: "Net result, cumulative", kind: "amount" },
  { id: "net", label: "Net result", kind: "amount" },
  { id: "winRate", label: "Win %", kind: "percent" },
  { id: "trades", label: "Trade count", kind: "count" },
  { id: "profitFactor", label: "Profit factor", kind: "ratio" },
  { id: "expectancy", label: "Expectancy (R)", kind: "ratio" },
  { id: "avgWinLoss", label: "Avg win / avg loss", kind: "ratio" },
];

const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const TONE = { win: colors.win, loss: colors.loss, breakeven: colors.axis } as const;
const GROUPINGS: readonly { value: Grouping; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];
/** In pips mode every amount is the gross price move, so "Net result" reads "Gross pips" (or ticks, points: V1.2 P2-a). */
const labelIn = (label: string, gross: string | null) => (gross ? label.replace("Net result", gross) : label);
const metricsIn = (gross: string | null) => PERFORMANCE_METRICS.map((m) => ({ ...m, label: labelIn(m.label, gross) }));
const metricOf = (id: PerformanceMetric, gross: string | null = null) => metricsIn(gross).find((m) => m.id === id)!;

/** The metric's value for one period, in the view mode for amounts; % , counts and R ratios otherwise. */
function valueOf(p: RepPoint, id: PerformanceMetric, mode: ViewMode, base: number | null): number | null {
  switch (id) {
    case "cumulative":
      return shownValue(p.cumulative, mode, base);
    case "net":
      return shownValue(p.net, mode, base);
    case "winRate":
      return p.winRate;
    case "trades":
      return p.trades;
    case "profitFactor":
      return p.profitFactor;
    case "expectancy":
      return p.expectancy;
    case "avgWinLoss":
      return p.avgWinLoss;
  }
}

/** Formatter for a metric's axis and tooltip. Ratios, rates and counts show no money, so privacy shows them. */
function formatterFor(id: PerformanceMetric, unit: Unit) {
  const kind = metricOf(id).kind;
  if (kind === "amount") return { full: unit.full, tick: unit.tick };
  if (kind === "percent") return { full: (v: number) => `${Math.round(v)}%`, tick: (v: number) => `${Math.round(v)}%` };
  if (kind === "count") return { full: (v: number) => `${v}`, tick: (v: number) => `${v}` };
  return { full: (v: number) => roundTo(v, 2).toFixed(2), tick: (v: number, step = 1) => roundTo(v, step < 1 ? 1 : 0).toFixed(step < 1 ? 1 : 0) };
}

function MetricSelect({ value, onChange, label, pips }: { value: PerformanceMetric; onChange: (v: PerformanceMetric) => void; label: string; pips: string | null }) {
  const items = metricsIn(pips).map((m) => ({ value: m.id, label: m.label }));
  return (
    <Select items={items} value={value} onValueChange={(v) => v && onChange(v as PerformanceMetric)}>
      <SelectTrigger aria-label={label} className="h-8 w-52">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((m) => (
          <SelectItem key={m.value} value={m.value}>
            {m.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * A Reports chart card (design-direction §2.8, `bfdcd393`): a metric picker, "+ Add metric" for a
 * second series on its own axis, and a Day / Week / Month grouping. Amounts follow the view mode;
 * the cumulative result is the gold area of §5.4, period results are win/loss bars.
 */
export function MetricChart({ id, title, initial }: { id: string; title: string; initial: PerformanceMetric }) {
  const { mode, base, step } = useShownAmountMode();
  const { figures } = useReports();
  const pips = mode === "pips" ? grossStepsLabel(step) : null;
  const unit = unitIn(mode, step);
  const reducedMotion = useReducedMotion();
  const [metric, setMetric] = useState<PerformanceMetric>(initial);
  const [second, setSecond] = useState<PerformanceMetric | null>(null);
  const [grouping, setGrouping] = useState<Grouping>("day");
  const series = figures.series[grouping];
  const data = series.map((p) => ({ label: p.label, r: p.net.r, trades: p.trades, expectancyTrades: p.expectancyTrades, a: valueOf(p, metric, mode, base), b: second ? valueOf(p, second, mode, base) : null }));
  const kind = metricOf(metric, pips).kind;
  const fa = formatterFor(metric, unit);
  const fb = second ? formatterFor(second, unit) : null;
  const aValues = data.flatMap((d) => (d.a === null ? [] : [d.a]));
  const aAxis = kind === "amount" ? axisFor(unit, aValues) : niceAxis(aValues);
  const bValues = data.flatMap((d) => (d.b === null ? [] : [d.b]));
  const bAxis = niceAxis(bValues);
  const asArea = metric === "cumulative";
  const asBars = !asArea;

  return (
    <section aria-labelledby={`${id}-title`} className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={`${id}-title`} className="sr-only">
          {title}
        </h2>
        <MetricSelect value={metric} onChange={setMetric} label={`${title}: metric`} pips={pips} />
        {second ? (
          <span className="inline-flex items-center gap-1">
            <MetricSelect value={second} onChange={setSecond} label={`${title}: second metric`} pips={pips} />
            <Button variant="ghost" size="icon-sm" aria-label="Remove second metric" onClick={() => setSecond(null)}>
              <X aria-hidden strokeWidth={1.5} />
            </Button>
          </span>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => setSecond(metric === "trades" ? "winRate" : "trades")}>
            <Plus aria-hidden strokeWidth={1.5} /> Add metric
          </Button>
        )}
        <Select items={GROUPINGS} value={grouping} onValueChange={(v) => v && setGrouping(v as Grouping)}>
          <SelectTrigger aria-label={`${title}: group by`} className="ml-auto h-8 w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GROUPINGS.map((g) => (
              <SelectItem key={g.value} value={g.value}>
                {g.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div
        className="h-[280px]"
        role="img"
        aria-label={`${metricOf(metric, pips).label}${second ? ` and ${metricOf(second, pips).label}` : ""} by ${grouping}, ${data.length} ${data.length === 1 ? "point" : "points"}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ ...chartTheme.margin, right: second ? 8 : 16 }}>
            <defs>
              <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colors.cumulative} stopOpacity={chartTheme.area.topOpacity} />
                <stop offset="100%" stopColor={colors.cumulative} stopOpacity={chartTheme.area.bottomOpacity} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={colors.grid} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} minTickGap={16} />
            <YAxis
              interval={0}
              yAxisId="a"
              width={56}
              tickLine={false}
              axisLine={false}
              tickMargin={axis.tickMargin}
              tick={tick}
              domain={aAxis.domain}
              ticks={aAxis.ticks}
              tickFormatter={(v: number) => fa.tick(v, stepOf(aAxis.ticks))}
            />
            {second ? (
              <YAxis
                interval={0}
                yAxisId="b"
                orientation="right"
                width={44}
                tickLine={false}
                axisLine={false}
                tickMargin={axis.tickMargin}
                tick={tick}
                domain={bAxis.domain}
                ticks={bAxis.ticks}
                tickFormatter={(v: number) => fb!.tick(v, stepOf(bAxis.ticks))}
              />
            ) : null}
            <ReferenceLine yAxisId="a" y={0} stroke={colors.cursor} />
            <Tooltip
              cursor={{ stroke: colors.cursor, fill: colors.grid }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
                    <p className="type-micro text-muted-foreground">
                      {p.label} · {p.trades} {p.trades === 1 ? "trade" : "trades"}
                      {metric === "expectancy" || second === "expectancy" ? ` · expectancy of ${p.expectancyTrades}` : ""}
                    </p>
                    <p className="type-card-title tabular-nums">
                      {metricOf(metric, pips).label}: {p.a === null ? "—" : fa.full(p.a)}
                    </p>
                    {second ? (
                      <p className="type-label tabular-nums">
                        {metricOf(second, pips).label}: {p.b === null ? "—" : fb!.full(p.b)}
                      </p>
                    ) : null}
                  </div>
                );
              }}
            />
            {asArea ? (
              <Area
                yAxisId="a"
                type="linear"
                dataKey="a"
                stroke={colors.cumulative}
                strokeWidth={chartTheme.line.strokeWidth}
                fill={`url(#${id}-fill)`}
                dot={false}
                isAnimationActive={!reducedMotion}
                animationDuration={chartTheme.drawInMs}
              />
            ) : null}
            {asBars ? (
              <Bar yAxisId="a" dataKey="a" radius={[chartTheme.bar.radius, chartTheme.bar.radius, 0, 0]} maxBarSize={40} minPointSize={2} isAnimationActive={!reducedMotion}>
                {data.map((d) => (
                  <Cell key={d.label} fill={kind === "amount" && d.r !== null ? TONE[resultOf(d.r)] : kind === "amount" ? colors.axis : colors.info} />
                ))}
              </Bar>
            ) : null}
            {second ? (
              <Line
                yAxisId="b"
                type="linear"
                dataKey="b"
                stroke={colors.info}
                strokeWidth={chartTheme.line.strokeWidth}
                dot={{ r: 3, fill: colors.surface, strokeWidth: 2 }}
                isAnimationActive={!reducedMotion}
              />
            ) : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ul className="type-label flex items-center justify-center gap-4 text-muted-foreground" aria-hidden>
        <li className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: asArea ? colors.cumulative : kind === "amount" ? colors.win : colors.info }} />
          {metricOf(metric, pips).label}
        </li>
        {second ? (
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: colors.info }} />
            {metricOf(second, pips).label}
          </li>
        ) : null}
      </ul>
    </section>
  );
}
