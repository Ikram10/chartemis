"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme, niceAxis, stepOf } from "@/components/charts/chart-theme";
import { axisFor } from "@/components/charts/series-charts";
import { resultOf } from "@/components/result-badge";
import { SampleSized } from "@/components/sample-size";
import { SegmentedControl } from "@/components/segmented-control";
import { ColumnGlyph } from "@/components/states";
import { TagChip } from "@/components/tag-chip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";
import { MASK, unitFor, useViewMode } from "@/lib/view-mode";
import { inMode } from "@/lab/trades-data";
import { TAG_CATEGORIES, tagReport, type TagRowStats } from "@/lab/reports-data";
import { AmountText, pct, PlainText, signedR } from "./stat-parts";

const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const TONE = { win: colors.win, loss: colors.loss, breakeven: colors.axis } as const;
const plural = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;

/** Category tabs, one per taxonomy category (playbook §8, audit_rubric §4). */
function CategoryTabs({ current }: { current: string }) {
  return (
    <nav aria-label="Tag categories" className="flex flex-wrap gap-1 rounded-md bg-raised p-1">
      {TAG_CATEGORIES.map((c) => (
        <Link
          key={c.id}
          href={`/lab/reports/tags/${c.id}`}
          aria-current={c.id === current ? "page" : undefined}
          className={cn(
            "inline-flex h-8 items-center rounded-sm px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
            c.id === current ? "segment-active" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {c.label}
        </Link>
      ))}
    </nav>
  );
}

function Headline({ label, row, children, hero = false }: { label: string; row: TagRowStats; children?: ReactNode; hero?: boolean }) {
  return (
    <section className="card-surface flex flex-col gap-2 p-5" aria-label={label}>
      <p className="type-label text-muted-foreground">{label}</p>
      <p className={cn(hero ? "text-xl" : "text-base", "font-semibold")}>{row.value}</p>
      {children ? <SampleSized trades={row.trades}>{children}</SampleSized> : <span className="type-label text-muted-foreground tabular-nums">{plural(row.trades)}</span>}
    </section>
  );
}

function ChartCard({ title, children, label }: { title: string; children: ReactNode; label: string }) {
  return (
    <section className="card-surface flex flex-col gap-3 p-5" aria-label={title}>
      <h3 className="type-card-title">{title}</h3>
      <div className="h-[240px]" role="img" aria-label={label}>
        {children}
      </div>
    </section>
  );
}

type CrossView = "winRate" | "net" | "trades";

/**
 * A tag report (design-direction §2.8, `7ccc672c`, `7bc4fa8c`): four headline cards, two charts,
 * the Summary table and the tag × pair cross analysis. Every figure carries its trade count and is
 * greyed under ~10 trades (§4). Mistakes are ranked by their cost in R against the clean-trade
 * average (Ikram, 18 Nov 2026), never by P&L.
 */
export function TagReport({ categoryId }: { categoryId: string }) {
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode);
  const reducedMotion = useReducedMotion();
  const [cross, setCross] = useState<CrossView>("net");
  const rep = tagReport(categoryId)!;
  const mistakes = categoryId === "mistakes";

  if (!rep.headline) {
    return (
      <div className="flex flex-col gap-6">
        <CategoryTabs current={categoryId} />
        <div className="card-surface flex flex-col items-center gap-3 px-6 py-16 text-center">
          <ColumnGlyph size={72} className="text-bronze" />
          <p className="type-card-title">No trades with these tags</p>
          <p className="type-label text-muted-foreground">Nothing in the date range carries a {rep.label} tag.</p>
        </div>
      </div>
    );
  }

  const h = rep.headline;
  const byCost = [...rep.rows].sort((a, b) => (a.costR ?? 0) - (b.costR ?? 0));
  const chartRows = rep.rows.map((r) => ({
    value: r.value,
    r: mistakes ? (r.costR ?? 0) : r.net.r,
    a: mistakes ? (r.costR ?? 0) : inMode(r.net, mode),
    winRate: r.winRatePct,
    trades: r.trades,
  }));
  const aAxis = mistakes ? axisFor(unitFor("r"), chartRows.map((c) => c.a)) : axisFor(unit, chartRows.map((c) => c.a));
  const aUnit = mistakes ? unitFor(mode === "privacy" ? "privacy" : "r") : unit;
  const wAxis = niceAxis([0, 100]);

  return (
    <div className="flex flex-col gap-6">
      <CategoryTabs current={categoryId} />
      <p className="type-label text-muted-foreground">
        One month of fixtures: every tag has fewer than 10 trades, so its figures are greyed and marked &ldquo;Low sample&rdquo;.
      </p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {mistakes ? (
          <>
            <Headline label="Costliest mistake" row={byCost[0]!} hero>
              <PlainText className="font-semibold text-terracotta">{signedR(byCost[0]!.costR!)}</PlainText>
            </Headline>
            <Headline label="Least costly mistake" row={byCost.at(-1)!}>
              <PlainText className="font-semibold">{signedR(byCost.at(-1)!.costR!)}</PlainText>
            </Headline>
            <Headline label="Most frequent" row={h.mostActive} />
            <section className="card-surface flex flex-col gap-2 p-5" aria-label="Clean trades">
              <p className="type-label text-muted-foreground">Trades with no mistake</p>
              <p className="text-base font-semibold">Average {mode === "privacy" ? MASK : signedR(rep.cleanAvgR!)}</p>
              <p className="type-label text-muted-foreground tabular-nums">{plural(rep.cleanTrades!)} · the baseline for cost</p>
            </section>
          </>
        ) : (
          <>
            <Headline label="Best performing" row={h.best} hero>
              <AmountText amount={h.best.net} className="font-semibold" />
            </Headline>
            <Headline label="Least performing" row={h.least}>
              <AmountText amount={h.least.net} className="font-semibold" />
            </Headline>
            <Headline label="Most active" row={h.mostActive} />
            <Headline label="Best win rate" row={h.bestWinRate}>
              <PlainText className="font-semibold">{pct(h.bestWinRate.winRatePct)}</PlainText>
            </Headline>
          </>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          title={mistakes ? "Cost against trades with no mistake (R)" : `${unit.netName === "gross pips" ? "Gross pips" : "Net result"} by tag`}
          label={`${mistakes ? "Cost in R" : "Net result"} for ${chartRows.length} tags`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartRows} margin={chartTheme.margin}>
              <CartesianGrid vertical={false} stroke={colors.grid} />
              <XAxis dataKey="value" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} interval={0} angle={-20} textAnchor="end" height={56} />
              <YAxis width={56} tickLine={false} axisLine={false} tick={tick} domain={aAxis.domain} ticks={aAxis.ticks} tickFormatter={(v: number) => aUnit.tick(v, stepOf(aAxis.ticks))} />
              <ReferenceLine y={0} stroke={colors.cursor} />
              <Tooltip
                cursor={{ fill: colors.grid }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as (typeof chartRows)[number] | undefined;
                  if (!active || !p) return null;
                  return (
                    <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
                      <p className="type-micro text-muted-foreground">
                        {p.value} · {plural(p.trades)}
                      </p>
                      <p className="type-card-title tabular-nums">{aUnit.full(p.a)}</p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="a" radius={[chartTheme.bar.radius, chartTheme.bar.radius, 0, 0]} maxBarSize={40} minPointSize={2} isAnimationActive={!reducedMotion}>
                {chartRows.map((c) => (
                  <Cell key={c.value} fill={TONE[resultOf(c.r)]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Win % by tag" label={`Win rate for ${chartRows.length} tags`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartRows} margin={chartTheme.margin}>
              <CartesianGrid vertical={false} stroke={colors.grid} />
              <XAxis dataKey="value" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} interval={0} angle={-20} textAnchor="end" height={56} />
              <YAxis width={44} tickLine={false} axisLine={false} tick={tick} domain={wAxis.domain} ticks={wAxis.ticks} tickFormatter={(v: number) => (mode === "privacy" ? "" : `${v}%`)} />
              <Tooltip
                cursor={{ fill: colors.grid }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as (typeof chartRows)[number] | undefined;
                  if (!active || !p) return null;
                  return (
                    <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
                      <p className="type-micro text-muted-foreground">
                        {p.value} · {plural(p.trades)}
                      </p>
                      <p className="type-card-title tabular-nums">{mode === "privacy" ? MASK : pct(p.winRate)}</p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="winRate" fill={colors.info} radius={[chartTheme.bar.radius, chartTheme.bar.radius, 0, 0]} maxBarSize={40} minPointSize={2} isAnimationActive={!reducedMotion} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <section aria-labelledby="tag-summary" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="tag-summary" className="type-card-title">
          Summary
        </h2>
        <div className="overflow-x-auto">
          <Table className="text-[13px]">
            <TableHeader>
              <TableRow>
                <TableHead className="type-micro text-muted-foreground">Tag</TableHead>
                {mistakes ? <TableHead className="type-micro text-right text-muted-foreground">Cost vs no mistake</TableHead> : null}
                <TableHead className="type-micro text-right text-muted-foreground">Win %</TableHead>
                <TableHead className="type-micro text-right text-muted-foreground">{mode === "pips" ? "Gross pips" : "Net"}</TableHead>
                <TableHead className="type-micro text-right text-muted-foreground">Trades</TableHead>
                <TableHead className="type-micro text-right text-muted-foreground">Avg daily volume</TableHead>
                <TableHead className="type-micro text-right text-muted-foreground">Avg win</TableHead>
                <TableHead className="type-micro text-right text-muted-foreground">Avg loss</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rep.rows.map((row) => (
                <TableRow key={row.value} className="h-10">
                  <TableCell>
                    <TagChip category={categoryId} value={row.value} />
                  </TableCell>
                  {mistakes ? (
                    <TableCell className="text-right">
                      <PlainText className={cn("font-medium", row.costR! < 0 ? "text-terracotta" : "text-laurel")}>{signedR(row.costR!)}</PlainText>
                    </TableCell>
                  ) : null}
                  <TableCell className="text-right">
                    <SampleSized trades={row.trades} className="justify-end">
                      <PlainText>{pct(row.winRatePct)}</PlainText>
                    </SampleSized>
                  </TableCell>
                  <TableCell className="text-right">
                    <AmountText amount={row.net} className="font-medium" />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.trades}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{row.avgDailyVolume.toFixed(2)}</TableCell>
                  <TableCell className="text-right">{row.avgWin ? <AmountText amount={row.avgWin} /> : "—"}</TableCell>
                  <TableCell className="text-right">{row.avgLoss ? <AmountText amount={row.avgLoss} /> : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <section aria-labelledby="tag-cross" className="card-surface flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="tag-cross" className="type-card-title">
            Cross analysis
          </h2>
          <SegmentedControl<CrossView>
            label="Cross analysis shows"
            value={cross}
            onValueChange={setCross}
            options={[
              { value: "winRate", label: "Win rate" },
              { value: "net", label: mode === "pips" ? "Pips" : "Net" },
              { value: "trades", label: "Trades" },
            ]}
          />
        </div>
        <div className="overflow-x-auto">
          <Table className="text-[13px]">
            <TableHeader>
              <TableRow>
                <TableHead className="type-micro text-muted-foreground">Tag</TableHead>
                {rep.pairs.map((p) => (
                  <TableHead key={p} className="type-micro text-right text-muted-foreground">
                    {p}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rep.rows.map((row) => (
                <TableRow key={row.value} className="h-10">
                  <TableCell>{row.value}</TableCell>
                  {rep.pairs.map((p) => {
                    const cell = rep.cross[row.value]![p]!;
                    const tint =
                      cross === "net" && cell.trades && !unit.masked
                        ? resultOf(cell.net.r) === "win"
                          ? "bg-[color-mix(in_srgb,var(--color-laurel)_var(--tint-strength),transparent)]"
                          : resultOf(cell.net.r) === "loss"
                            ? "bg-[color-mix(in_srgb,var(--color-terracotta)_var(--tint-strength),transparent)]"
                            : ""
                        : "";
                    return (
                      <TableCell key={p} className={cn("text-right tabular-nums", tint)}>
                        {cell.trades === 0 ? (
                          <span className="text-muted-foreground">—</span>
                        ) : cross === "trades" ? (
                          cell.trades
                        ) : cross === "winRate" ? (
                          <PlainText>{`${pct(cell.winRatePct)} of ${cell.trades}`}</PlainText>
                        ) : (
                          <AmountText amount={cell.net} />
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
