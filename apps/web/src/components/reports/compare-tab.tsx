"use client";

import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme, stepOf } from "@/components/charts/chart-theme";
import { axisFor } from "@/components/charts/series-charts";
import { isSmallSample } from "@/components/sample-size";
import { ColumnGlyph } from "@/components/states";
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
function Line_({ label, a, b, diff, smallA, smallB }: { label: string; a: ReactNode; b: ReactNode; diff: ReactNode; smallA: boolean; smallB: boolean }) {
  return (
    <TableRow className="h-10">
      <TableCell className="text-muted-foreground">{label}</TableCell>
      <TableCell className={cn("text-right", smallA && "text-muted-foreground")}>{a}</TableCell>
      <TableCell className={cn("text-right", smallB && "text-muted-foreground")}>{b}</TableCell>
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
          <span className="h-0.5 w-4 rounded-full" style={{ background: colors.cumulative }} /> {a.label}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed" style={{ borderColor: colors.info }} /> {b.label}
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
  const smallA = isSmallSample(a.stats.trades);
  const smallB = isSmallSample(b.stats.trades);
  const diffSmall = smallA || smallB;
  const diffAmount = (x: Amount, y: Amount) => <AmountText amount={sumAmounts([x, neg(y)])} muted />;
  const sp = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v))} pts`;
  const noLoss = (side: CompareSide) => side.stats.losses === 0;
  const noWin = (side: CompareSide) => side.stats.wins === 0;
  const dash = (why: string) => <span className="type-label text-muted-foreground">— {why}</span>;
  const smallNote = [smallA ? a.label : null, smallB ? b.label : null].filter(Boolean);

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
          <ColumnGlyph size={48} className="text-bronze" />
          <p className="type-card-title">Pick two groups and generate the report</p>
          <p className="type-label text-muted-foreground">Each group filters by symbol, tags, side, result and dates.</p>
        </div>
      ) : (
        <>
          <section aria-labelledby="compare-net" className="card-surface flex flex-wrap items-end gap-x-12 gap-y-4 p-5">
            <div className="flex flex-col gap-1">
              <h2 id="compare-net" className="type-label text-muted-foreground">
                Difference · {a.label} − {b.label}
              </h2>
              <AmountText amount={sumAmounts([a.stats.net, neg(b.stats.net)])} className="type-kpi-hero" muted={diffSmall} />
            </div>
            <div className="flex flex-col gap-1 pb-1.5">
              <p className="type-label text-muted-foreground">
                {a.label} · {plural(a.stats.trades)}
              </p>
              <AmountText amount={a.stats.net} className="type-kpi" muted={smallA} />
            </div>
            <div className="flex flex-col gap-1 pb-1.5">
              <p className="type-label text-muted-foreground">
                {b.label} · {plural(b.stats.trades)}
              </p>
              <AmountText amount={b.stats.net} className="type-kpi" muted={smallB} />
            </div>
            {smallNote.length ? (
              <p className="type-label pb-2 text-muted-foreground">
                {smallNote.join(" and ")} {smallNote.length === 1 ? "has" : "have"} fewer than 10 trades, so {smallNote.length === 1 ? "its" : "their"} figures are greyed.
              </p>
            ) : null}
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
                <Line_ label="Trades" a={a.stats.trades} b={b.stats.trades} diff={a.stats.trades - b.stats.trades} smallA={false} smallB={false} />
                <Line_ label="Net result" a={<AmountText amount={a.stats.net} muted={smallA} />} b={<AmountText amount={b.stats.net} muted={smallB} />} diff={diffAmount(a.stats.net, b.stats.net)} smallA={smallA} smallB={smallB} />
                <Line_ label="Win %" a={<PlainText>{pct(a.stats.winRatePct)}</PlainText>} b={<PlainText>{pct(b.stats.winRatePct)}</PlainText>} diff={<PlainText>{sp(a.stats.winRatePct - b.stats.winRatePct)}</PlainText>} smallA={smallA} smallB={smallB} />
                <Line_
                  label="Profit factor (R)"
                  a={a.stats.profitFactor === null ? dash("no losses") : <PlainText>{ratio(a.stats.profitFactor)}</PlainText>}
                  b={b.stats.profitFactor === null ? dash("no losses") : <PlainText>{ratio(b.stats.profitFactor)}</PlainText>}
                  diff={a.stats.profitFactor === null || b.stats.profitFactor === null ? dash("") : <PlainText>{ratio(a.stats.profitFactor - b.stats.profitFactor)}</PlainText>}
                  smallA={smallA}
                  smallB={smallB}
                />
                <Line_
                  label={`Trade expectancy (R, of ${a.stats.expectancyTrades} / ${b.stats.expectancyTrades})`}
                  a={<SignedRText value={a.stats.expectancyR} bySign muted={isSmallSample(a.stats.expectancyTrades)} />}
                  b={<SignedRText value={b.stats.expectancyR} bySign muted={isSmallSample(b.stats.expectancyTrades)} />}
                  diff={a.stats.expectancyR === null || b.stats.expectancyR === null ? dash("") : <SignedRText value={a.stats.expectancyR - b.stats.expectancyR} muted />}
                  smallA={smallA}
                  smallB={smallB}
                />
                <Line_
                  label="Average win"
                  a={noWin(a) ? dash("no wins") : <AmountText amount={a.stats.avgWin} muted={smallA} />}
                  b={noWin(b) ? dash("no wins") : <AmountText amount={b.stats.avgWin} muted={smallB} />}
                  diff={noWin(a) || noWin(b) ? dash("") : diffAmount(a.stats.avgWin, b.stats.avgWin)}
                  smallA={smallA}
                  smallB={smallB}
                />
                <Line_
                  label="Average loss"
                  a={noLoss(a) ? dash("no losses") : <AmountText amount={a.stats.avgLoss} muted={smallA} />}
                  b={noLoss(b) ? dash("no losses") : <AmountText amount={b.stats.avgLoss} muted={smallB} />}
                  diff={noLoss(a) || noLoss(b) ? dash("") : diffAmount(a.stats.avgLoss, b.stats.avgLoss)}
                  smallA={smallA}
                  smallB={smallB}
                />
                <Line_
                  label="Deepest fall of the group's trades (R)"
                  a={<SignedRText value={a.deepestFallR} muted={smallA} />}
                  b={<SignedRText value={b.deepestFallR} muted={smallB} />}
                  diff={<SignedRText value={a.deepestFallR - b.deepestFallR} muted />}
                  smallA={smallA}
                  smallB={smallB}
                />
              </TableBody>
            </Table>
            <p className="type-label text-muted-foreground">A group is not an account, so its fall is measured on its own cumulative net R, with no balance or %.</p>
          </section>

          <CompareChart a={a} b={b} />
        </>
      )}
    </div>
  );
}
