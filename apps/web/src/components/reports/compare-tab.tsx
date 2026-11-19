"use client";

import { ChevronDown, GitCompareArrows } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme, stepOf } from "@/components/charts/chart-theme";
import { axisFor } from "@/components/charts/series-charts";
import { isSmallSample } from "@/components/sample-size";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";
import { sumAmounts, unitFor, useViewMode, type Amount } from "@/lib/view-mode";
import { inMode } from "@/lab/trades-data";
import { COMPARE_SAMPLE, compareGroups, type CompareSide } from "@/lab/reports-data";
import { AmountText, pct, PlainText, ratio, SignedRText } from "./stat-parts";

const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const plural = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;
const neg = (a: Amount): Amount => ({ r: -a.r, usd: -a.usd, pips: -a.pips });

/** A read-only filter field in the shape of TradeZella's Compare selects (lab: preset, not editable). */
function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="type-label text-muted-foreground">{label}</p>
      <div className="flex h-9 items-center justify-between rounded-md border border-input bg-surface px-3 text-sm">
        <span className={value === "Any" ? "text-muted-foreground" : undefined}>{value}</span>
        <ChevronDown aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground" />
      </div>
    </div>
  );
}

function GroupCard({ title, symbol }: { title: string; symbol: string }) {
  return (
    <section aria-label={title} className="card-surface flex flex-col gap-4 p-5">
      <h2 className="type-card-title">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Symbol" value={symbol} />
        <Field label="Tags" value="Any" />
        <Field label="Side" value="Any" />
        <Field label="Start date" value="1 Nov 2026" />
        <Field label="Trade result" value="Any" />
        <Field label="End date" value="19 Nov 2026" />
      </div>
    </section>
  );
}

/** One comparison row: both groups and the difference (#1 − #2); figures under ~10 trades are greyed. */
function Line_({ label, a, b, diff, small }: { label: string; a: ReactNode; b: ReactNode; diff: ReactNode; small: boolean }) {
  return (
    <TableRow className="h-10">
      <TableCell className="text-muted-foreground">{label}</TableCell>
      <TableCell className={cn("text-right", small && "text-muted-foreground")}>{a}</TableCell>
      <TableCell className={cn("text-right", small && "text-muted-foreground")}>{b}</TableCell>
      <TableCell className={cn("text-right text-muted-foreground")}>{diff}</TableCell>
    </TableRow>
  );
}

function CompareChart({ a, b }: { a: CompareSide; b: CompareSide }) {
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode);
  const reducedMotion = useReducedMotion();
  const days = [...new Set([...a.cumulative, ...b.cumulative].map((p) => Number(p.day.split(" ")[0])))].sort((x, y) => x - y);
  const at = (side: CompareSide, dom: number) => {
    const upTo = side.cumulative.filter((p) => Number(p.day.split(" ")[0]) <= dom).at(-1);
    return inMode(upTo?.cum ?? sumAmounts([]), mode);
  };
  const data = [{ label: "Start", a: 0, b: 0 }, ...days.map((d) => ({ label: `${d} Nov`, a: at(a, d), b: at(b, d) }))];
  const yAxis = axisFor(unit, data.flatMap((d) => [d.a, d.b]));
  return (
    <section aria-labelledby="compare-chart" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="compare-chart" className="type-card-title">
        Cumulative result
      </h2>
      <div className="h-[260px]" role="img" aria-label={`Cumulative ${unit.netName}: ${a.label} against ${b.label}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={chartTheme.margin}>
            <CartesianGrid vertical={false} stroke={colors.grid} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} minTickGap={16} />
            <YAxis
              width={56}
              interval={0}
              tickLine={false}
              axisLine={false}
              tick={tick}
              domain={yAxis.domain}
              ticks={yAxis.ticks}
              tickFormatter={(v: number) => unit.tick(v, stepOf(yAxis.ticks))}
            />
            <ReferenceLine y={0} stroke={colors.cursor} />
            <Tooltip
              cursor={{ stroke: colors.cursor }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
                    <p className="type-micro text-muted-foreground">{p.label}</p>
                    <p className="type-label tabular-nums">
                      {a.label}: {unit.full(p.a)}
                    </p>
                    <p className="type-label tabular-nums">
                      {b.label}: {unit.full(p.b)}
                    </p>
                  </div>
                );
              }}
            />
            <Line type="linear" dataKey="a" stroke={colors.cumulative} strokeWidth={chartTheme.line.strokeWidth} dot={false} isAnimationActive={!reducedMotion} />
            <Line
              type="linear"
              dataKey="b"
              stroke={colors.info}
              strokeWidth={chartTheme.line.strokeWidth}
              strokeDasharray="6 4"
              dot={false}
              isAnimationActive={!reducedMotion}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="type-label flex justify-center gap-5 text-muted-foreground" aria-hidden>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-primary" /> {a.label}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed border-moonlight" /> {b.label}
        </li>
      </ul>
    </section>
  );
}

/**
 * Compare (design-direction §2.8, `39f1aaef`): two filter groups and Generate report. The lab's
 * sample compares EUR/USD with USD/CAD over November (Ikram, 19 Nov 2026).
 */
export function CompareTab({ generated: initiallyGenerated = true }: { generated?: boolean }) {
  const [generated, setGenerated] = useState(initiallyGenerated);
  const [a, b] = compareGroups();
  const small = isSmallSample(a.stats.trades) || isSmallSample(b.stats.trades);
  const diffAmount = (x: Amount, y: Amount) => <AmountText amount={sumAmounts([x, neg(y)])} muted />;
  const diffNum = (x: number | null, y: number | null, f: (v: number) => string) => (x === null || y === null ? "—" : <PlainText>{f(x - y)}</PlainText>);
  const sp = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v))} pts`;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <GroupCard title="Group #1" symbol={COMPARE_SAMPLE.a.label} />
        <GroupCard title="Group #2" symbol={COMPARE_SAMPLE.b.label} />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => setGenerated(false)}>
          Reset
        </Button>
        <Button onClick={() => setGenerated(true)}>Generate report</Button>
      </div>

      {!generated ? (
        <div className="card-surface flex flex-col items-center gap-3 px-6 py-14 text-center">
          <GitCompareArrows aria-hidden strokeWidth={1.5} className="size-8 text-muted-foreground" />
          <p className="type-card-title">Pick two groups and generate the report</p>
          <p className="type-label text-muted-foreground">Each group filters by symbol, tags, side, result and dates.</p>
        </div>
      ) : (
        <>
          <section aria-labelledby="compare-net" className="card-surface flex flex-wrap items-end gap-x-12 gap-y-4 p-5">
            <div className="flex flex-col gap-1">
              <h2 id="compare-net" className="type-label text-muted-foreground">
                {a.label} · net · {plural(a.stats.trades)}
              </h2>
              <AmountText amount={a.stats.net} className="type-kpi-hero" muted={isSmallSample(a.stats.trades)} />
            </div>
            <div className="flex flex-col gap-1 pb-1.5">
              <p className="type-label text-muted-foreground">
                {b.label} · net · {plural(b.stats.trades)}
              </p>
              <AmountText amount={b.stats.net} className="text-2xl font-semibold" muted={isSmallSample(b.stats.trades)} />
            </div>
            {small ? <p className="type-label pb-2 text-muted-foreground">Both groups have fewer than 10 trades, so their figures are greyed.</p> : null}
          </section>

          <section aria-labelledby="compare-table" className="card-surface flex flex-col gap-3 p-5">
            <h2 id="compare-table" className="type-card-title">
              Side by side
            </h2>
            <Table className="text-[13px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="type-micro text-muted-foreground">Figure</TableHead>
                  <TableHead className="type-micro text-right text-muted-foreground">Group #1 · {a.label}</TableHead>
                  <TableHead className="type-micro text-right text-muted-foreground">Group #2 · {b.label}</TableHead>
                  <TableHead className="type-micro text-right text-muted-foreground">Difference (#1 − #2)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <Line_ label="Trades" a={a.stats.trades} b={b.stats.trades} diff={a.stats.trades - b.stats.trades} small={false} />
                <Line_ label="Net result" a={<AmountText amount={a.stats.net} muted={small} />} b={<AmountText amount={b.stats.net} muted={small} />} diff={diffAmount(a.stats.net, b.stats.net)} small={small} />
                <Line_ label="Win %" a={<PlainText>{pct(a.stats.winRatePct)}</PlainText>} b={<PlainText>{pct(b.stats.winRatePct)}</PlainText>} diff={diffNum(a.stats.winRatePct, b.stats.winRatePct, sp)} small={small} />
                <Line_ label="Profit factor (R)" a={<PlainText>{ratio(a.stats.profitFactor)}</PlainText>} b={<PlainText>{ratio(b.stats.profitFactor)}</PlainText>} diff={diffNum(a.stats.profitFactor, b.stats.profitFactor, (v) => ratio(v))} small={small} />
                <Line_ label="Trade expectancy (R)" a={<SignedRText value={a.stats.expectancyR} muted={small} />} b={<SignedRText value={b.stats.expectancyR} muted={small} />} diff={<SignedRText value={a.stats.expectancyR - b.stats.expectancyR} muted />} small={small} />
                <Line_ label="Average win" a={<AmountText amount={a.stats.avgWin} muted={small} />} b={<AmountText amount={b.stats.avgWin} muted={small} />} diff={diffAmount(a.stats.avgWin, b.stats.avgWin)} small={small} />
                <Line_ label="Average loss" a={<AmountText amount={a.stats.avgLoss} muted={small} />} b={<AmountText amount={b.stats.avgLoss} muted={small} />} diff={diffAmount(a.stats.avgLoss, b.stats.avgLoss)} small={small} />
                <Line_ label="Max drawdown, realised" a={<AmountText amount={a.drawdown.max} muted={small} />} b={<AmountText amount={b.drawdown.max} muted={small} />} diff={diffAmount(a.drawdown.max, b.drawdown.max)} small={small} />
              </TableBody>
            </Table>
          </section>

          <CompareChart a={a} b={b} />
        </>
      )}
    </div>
  );
}
