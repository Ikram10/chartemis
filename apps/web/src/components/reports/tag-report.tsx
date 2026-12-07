"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme, niceAxis, rAxis, stepOf } from "@/components/charts/chart-theme";
import { axisFor } from "@/components/charts/series-charts";
import { resultOf } from "@/components/result-badge";
import { isSmallSample, SampleSized, LowSamplePill } from "@/components/sample-size";
import { SegmentedControl } from "@/components/segmented-control";
import { TagChip } from "@/components/tag-chip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { InfoTip } from "@/components/info-tip";
import { cn } from "@/lib/utils";
import { usePageSize } from "@/components/steps-context";
import { unitIn, useLots } from "@/lib/view-mode";
import type { RepTagReport, RepTagRow } from "@/lib/reports/figures";
import { shownSign } from "@/lib/format";
import { AmountText, pct, PlainText, shownValue, signedR, useNetLabel, useShownAmountMode } from "./stat-parts";

type TagRowStats = RepTagRow;

const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const plural = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;
/** Category tabs, one per tag category in the library, plus Model, Session and Execution window. */
function CategoryTabs({ current, categories, basePath, query = "" }: { current: string; categories: readonly { id: string; label: string }[]; basePath: string; query?: string }) {
  return (
    <nav aria-label="Tag categories" className="flex flex-wrap gap-1 rounded-md bg-raised p-1">
      {categories.map((c) => (
        <Link
          key={c.id}
          href={`${basePath}${c.id}${query ? `?${query}` : ""}`}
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

/** "3 tags tied" when a headline spot is shared, so a tie is never hidden behind one name. */
const tieNote = (n: number) => (n > 1 ? `${n} tags tied` : null);

function Headline({ label, row, ties, children, hero = false }: { label: string; row: TagRowStats; ties: number; children?: ReactNode; hero?: boolean }) {
  const tie = tieNote(ties);
  return (
    <section className="card-surface flex flex-col gap-2 p-5" aria-label={label}>
      <p className="type-label text-muted-foreground">{label}</p>
      <p className={cn(hero ? "text-xl" : "text-base", "font-semibold")}>
        {row.label}
        {tie ? <span className="type-label ml-2 font-normal text-muted-foreground">· {tie}</span> : null}
      </p>
      {children ? (
        <SampleSized trades={row.trades} pill>{children}</SampleSized>
      ) : (
        <SampleSized trades={row.trades} pill>
          <span className="sr-only">{plural(row.trades)}</span>
        </SampleSized>
      )}
    </section>
  );
}

/**
 * A mistake's cost in R against trades with no mistake (Ikram, 18 Nov 2026). Shown one way only:
 * below zero it cost R (terracotta); at or above zero it beat the clean trades, which is luck, not
 * a gain (muted, worded). Greyed like every figure under ~10 trades.
 */
function CostText({ costR, trades, className }: { costR: number; trades: number; className?: string }) {
  const small = isSmallSample(trades);
  // Decided on the value as shown (feature-parity "Rule cost"; rules-auditor, 30 Nov).
  const sign = shownSign(costR);
  // Level with the clean trades: neither a cost nor an outperformance (Ikram, 30 Nov 2026, Q77).
  if (sign === 0)
    return (
      <span className="inline-flex flex-col items-end gap-0.5">
        <span className={cn("tabular-nums text-muted-foreground", className)}>{signedR(0)}</span>
        <span className="type-label whitespace-normal text-right font-normal text-muted-foreground">Same as clean trades <span className="whitespace-nowrap">(n = {trades})</span></span>
      </span>
    );
  if (sign > 0) {
    // Shown as it is, never as a gain (Ikram, 19 Nov 2026): neutral, with the note, greyed like any low sample.
    return (
      <span className="inline-flex flex-col items-end gap-0.5">
        <span className={cn("tabular-nums", small ? "text-muted-foreground" : "text-foreground", className)}>{signedR(costR)}</span>
        <span className="type-label whitespace-normal text-right font-normal text-muted-foreground">Outperformed clean trades <span className="whitespace-nowrap">(n = {trades})</span></span>
      </span>
    );
  }
  return <span className={cn("tabular-nums", small ? "text-muted-foreground" : "text-terracotta", className)}>{signedR(costR)}</span>;
}

type TagMetric = "net" | "cost" | "winRate" | "trades" | "avgWin" | "avgLoss";

/**
 * A tag chart with a metric picker (`7ccc672c`): horizontal bars, tags on the Y axis so long
 * names read in full. Bars of tags under ~10 trades are drawn muted and say so in the tooltip.
 */
function TagMetricChart({ id, title, rows, initial, mistakes }: { id: string; title: string; rows: readonly TagRowStats[]; initial: TagMetric; mistakes: boolean }) {
  const { mode, base, step } = useShownAmountMode();
  const unit = unitIn(mode, step);
  const netLabel = useNetLabel();
  const reducedMotion = useReducedMotion();
  const [metric, setMetric] = useState<TagMetric>(initial);
  const items: { value: TagMetric; label: string }[] = [
    ...(mistakes ? [{ value: "cost" as const, label: "Cost vs no mistake (R)" }] : []),
    { value: "net", label: netLabel("Net result") },
    { value: "winRate", label: "Win %" },
    { value: "trades", label: "Trade count" },
    { value: "avgWin", label: "Average win" },
    { value: "avgLoss", label: "Average loss" },
  ];
  const label = items.find((i) => i.value === metric)!.label;
  const data = rows.map((r) => {
    const v =
      metric === "net"
        ? (shownValue(r.net, mode, base) ?? 0)
        : metric === "cost"
          ? (r.costR ?? 0)
          : metric === "winRate"
            ? (r.winRatePct ?? 0)
            : metric === "trades"
              ? r.trades
              : metric === "avgWin"
                ? (r.avgWin ? (shownValue(r.avgWin, mode, base) ?? 0) : 0)
                : (r.avgLoss ? (shownValue(r.avgLoss, mode, base) ?? 0) : 0);
    const sign = metric === "net" ? (r.net.r ?? 0) : metric === "cost" ? ((r.costR ?? 0) < 0 ? -1 : 0) : 0;
    return { value: r.label, v, sign, trades: r.trades, small: isSmallSample(r.trades) };
  });
  const amount = metric === "net" || metric === "avgWin" || metric === "avgLoss";
  // Win % always runs 0–100, so bar length means the same on every tab.
  const xAxis =
    metric === "winRate"
      ? { domain: [0, 100] as [number, number], ticks: [0, 20, 40, 60, 80, 100] }
      : amount
        ? axisFor(unit, data.map((d) => d.v))
        : metric === "cost"
          ? rAxis(data.map((d) => d.v))
          : niceAxis(data.map((d) => d.v));
  const fmt = (v: number) =>
    amount ? unit.full(v) : metric === "cost" ? signedR(v) : metric === "winRate" ? `${Math.round(v)}%` : `${v}`;
  const fill = (d: (typeof data)[number]) => {
    if (d.small) return colors.axis;
    if (metric === "net") return resultOf(d.sign) === "win" ? colors.win : resultOf(d.sign) === "loss" ? colors.loss : colors.axis;
    if (metric === "cost") return d.sign < 0 ? colors.loss : colors.axis;
    return colors.info;
  };
  const height = Math.max(200, data.length * 34 + 40);

  return (
    <section className="card-surface flex flex-col gap-3 p-5" aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`${id}-title`} className="type-card-title">
          {title}
        </h3>
        <Select items={items} value={metric} onValueChange={(v) => v && setMetric(v as TagMetric)}>
          <SelectTrigger aria-label={`${title}: metric`} className="h-8 w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((i) => (
              <SelectItem key={i.value} value={i.value}>
                {i.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div style={{ height }} role="img" aria-label={`${label} for ${data.length} tags; tags under 10 trades are muted`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid horizontal={false} stroke={colors.grid} />
            <XAxis
              type="number"
              tickLine={false}
              axisLine={false}
              tick={tick}
              domain={xAxis.domain}
              ticks={xAxis.ticks}
              interval={0}
              tickFormatter={(v: number) => (amount ? unit.tick(v, stepOf(xAxis.ticks)) : metric === "cost" ? `${v}R` : metric === "winRate" ? `${v}%` : `${v}`)}
            />
            <YAxis type="category" dataKey="value" width={180} tickLine={false} axisLine={false} tick={tick} interval={0} />
            <ReferenceLine x={0} stroke={colors.cursor} />
            <Tooltip
              cursor={{ fill: colors.grid }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
                    <p className="type-micro text-muted-foreground">
                      {p.value} · {plural(p.trades)}
                      {p.small ? " · low sample" : ""}
                    </p>
                    <p className="type-card-title tabular-nums">{fmt(p.v)}</p>
                  </div>
                );
              }}
            />
            <Bar dataKey="v" radius={[0, chartTheme.bar.radius, chartTheme.bar.radius, 0]} maxBarSize={22} minPointSize={2} isAnimationActive={!reducedMotion}>
              {data.map((d) => (
                <Cell key={d.value} fill={fill(d)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

/** The tag cell of a table row. A row under ~10 trades is greyed with its count; the page's one Low sample pill says why (V1.1 P0-5). */
function TagCell({ category, row, description }: { category: string; row: TagRowStats; description?: string }) {
  return (
    <span className="flex items-center gap-2">
      {row.none ? <span className="text-muted-foreground">{row.label}</span> : <TagChip category={category} value={row.value} label={row.label} description={description} />}
    </span>
  );
}

type CrossView = "winRate" | "net" | "trades";

/**
 * A tag report (design-direction §2.8, `7ccc672c`, `7bc4fa8c`): four headline cards, two charts
 * with metric pickers, the Summary table and the tag × pair cross analysis. Every figure carries
 * its trade count and is greyed under ~10 trades (§4). Mistakes are ranked by their cost in R
 * against reviewed trades with no mistake (Ikram, 18 Nov 2026), never by P&L.
 */
export function TagReport({
  report: rep,
  categories,
  basePath,
  descriptions = {},
  query,
}: {
  report: RepTagReport;
  /** The tabs: every category reported, in order. */
  categories: readonly { id: string; label: string }[];
  /** The tag report pages' path, the category id appended. */
  basePath: string;
  /** Tag descriptions by `category:value`, shown on the chips. */
  descriptions?: Readonly<Record<string, string>>;
  /** The URL's filters and date range, carried to the other categories. */
  query?: string;
}) {
  const { mode, step } = useShownAmountMode();
  const unit = unitIn(mode, step);
  const netLabel = useNetLabel();
  const size = usePageSize();
  const lots = useLots(size.format);
  const [cross, setCross] = useState<CrossView>("net");
  const categoryId = rep.id;
  const mistakes = rep.mistakes;
  const tabs = <CategoryTabs current={categoryId} categories={categories} basePath={basePath} query={query} />;

  if (!rep.headline) {
    return (
      <div className="flex flex-col gap-6">
        {tabs}
        <div className="card-surface flex flex-col items-center gap-3 px-6 py-16 text-center">
          <p className="type-card-title">No trades with these tags</p>
          <p className="type-label text-muted-foreground">Nothing in the date range carries a {rep.label} tag.</p>
        </div>
      </div>
    );
  }

  const byValue = new Map(rep.rows.map((r) => [r.value, r]));
  const h = {
    best: byValue.get(rep.headline.best)!,
    least: byValue.get(rep.headline.least)!,
    mostActive: byValue.get(rep.headline.mostActive)!,
    bestWinRate: byValue.get(rep.headline.bestWinRate)!,
    ties: rep.headline.ties,
  };
  const byCost = rep.rows.filter((r) => r.costR !== undefined).sort((a, b) => a.costR! - b.costR!);
  const costTies = (v: number) => rep.rows.filter((r) => r.costR === v).length;
  // Only real costs (below zero) can be the smallest cost (Ikram, 19 Nov 2026); outperformers stay in the table.
  const costs = byCost.filter((r) => shownSign(r.costR!) < 0);

  return (
    <div className="flex flex-col gap-6">
      {tabs}
      {/* How mistake cost is measured is in its (i); the Low sample pill sits on the Summary card (V1.1 P0-5). */}
      {mistakes ? (
        <span className="type-label inline-flex items-center gap-1.5 text-muted-foreground">
          Cost against your clean trades
          <InfoTip label="About mistake cost" text="Each cost is measured against your clean graded trades. Execution is graded separately from outcome." />
        </span>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {mistakes ? (
          <>
            {byCost.length ? (
              <Headline label="Costliest mistake" row={byCost[0]!} ties={costTies(byCost[0]!.costR!)} hero>
                <CostText costR={byCost[0]!.costR!} trades={byCost[0]!.withR} className="text-2xl font-semibold" />
              </Headline>
            ) : (
              <section className="card-surface flex flex-col gap-2 p-5" aria-label="Costliest mistake">
                <p className="type-label text-muted-foreground">Costliest mistake</p>
                <p className="type-label text-muted-foreground">No cost can be measured: no clean graded trade to compare with.</p>
              </section>
            )}
            {costs.length ? (
              <Headline label="Smallest cost" row={costs.at(-1)!} ties={costTies(costs.at(-1)!.costR!)}>
                <CostText costR={costs.at(-1)!.costR!} trades={costs.at(-1)!.withR} className="font-semibold" />
              </Headline>
            ) : (
              <section className="card-surface flex flex-col gap-2 p-5" aria-label="Smallest cost">
                <p className="type-label text-muted-foreground">Smallest cost</p>
                <p className="type-label text-muted-foreground">No mistake cost R in this range.</p>
              </section>
            )}
            <Headline label="Most frequent" row={h.mostActive} ties={h.ties.mostActive} />
            <section className="card-surface flex flex-col gap-2 p-5" aria-label="Clean trades">
              <p className="type-label text-muted-foreground">Graded trades with no mistake, no rule break and no hard rule missed</p>
              <p className="text-base font-semibold">
                {rep.cleanAvgR === undefined ? "No clean graded trades" : <>Average <PlainText>{signedR(rep.cleanAvgR)}</PlainText></>}
              </p>
              <SampleSized trades={rep.cleanTrades ?? 0}>
                <span className="type-label text-muted-foreground">the baseline every cost uses</span>
              </SampleSized>
            </section>
          </>
        ) : (
          <>
            <Headline label="Best performing" row={h.best} ties={h.ties.best} hero>
              <AmountText amount={h.best.net} className="text-2xl font-semibold" muted={isSmallSample(h.best.trades)} />
            </Headline>
            {rep.rows.length === 1 ? (
              <section className="card-surface flex flex-col gap-2 p-5" aria-label="Least performing">
                <p className="type-label text-muted-foreground">Least performing</p>
                <p className="type-label text-muted-foreground">Only one tag in this period.</p>
              </section>
            ) : (
              <Headline label="Least performing" row={h.least} ties={h.ties.least}>
                <AmountText amount={h.least.net} className="font-semibold" muted={isSmallSample(h.least.trades)} />
              </Headline>
            )}
            <Headline label="Most active" row={h.mostActive} ties={h.ties.mostActive} />
            <Headline label="Best win rate" row={h.bestWinRate} ties={h.ties.bestWinRate}>
              <PlainText className="font-semibold">{pct(h.bestWinRate.winRatePct)}</PlainText>
            </Headline>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <TagMetricChart id="tag-chart-1" title="By tag" rows={rep.rows} initial={mistakes ? "cost" : "net"} mistakes={mistakes} />
        <TagMetricChart id="tag-chart-2" title="Compared with" rows={rep.rows} initial="winRate" mistakes={mistakes} />
      </div>

      <section aria-labelledby="tag-summary" className="card-surface flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="tag-summary" className="type-card-title">
            Summary
          </h2>
          {rep.rows.some((r) => isSmallSample(r.trades)) ? (
            <LowSamplePill
              text={
                rep.rows.every((r) => isSmallSample(r.trades))
                  ? "Every tag here has fewer than 10 trades, so all its figures are greyed."
                  : `${rep.rows.filter((r) => isSmallSample(r.trades)).length} of ${rep.rows.length} tags have fewer than 10 trades; their figures are greyed.`
              }
            />
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <Table className="text-[13px]">
            <TableHeader>
              <TableRow>
                <TableHead className="type-micro text-muted-foreground">Tag</TableHead>
                {mistakes ? <TableHead className="type-micro text-right text-muted-foreground">Cost vs no mistake</TableHead> : null}
                <TableHead className="type-micro text-right text-muted-foreground">Trades</TableHead>
                <TableHead className="type-micro text-right text-muted-foreground">Win %</TableHead>
                <TableHead className="type-micro text-right text-muted-foreground">{netLabel("Net")}</TableHead>
                <TableHead className="type-micro text-right text-muted-foreground">{size.unit === null ? "Avg daily size" : `Avg daily ${size.units}`}</TableHead>
                <TableHead className="type-micro text-right text-muted-foreground">Avg win</TableHead>
                <TableHead className="type-micro text-right text-muted-foreground">Avg loss</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rep.rows.map((row) => {
                const small = isSmallSample(row.trades);
                return (
                  <TableRow key={row.value} className="h-10">
                    <TableCell>
                      <TagCell category={categoryId} row={row} description={descriptions[`${categoryId}:${row.value}`]} />
                    </TableCell>
                    {mistakes ? (
                      <TableCell className="text-right">
                        {row.costR === undefined ? <span className="text-muted-foreground">—</span> : <CostText costR={row.costR} trades={row.withR} />}
                      </TableCell>
                    ) : null}
                    <TableCell className="text-right tabular-nums">{row.trades}</TableCell>
                    <TableCell className={cn("text-right", small && "text-muted-foreground")}>
                      <PlainText>{pct(row.winRatePct)}</PlainText>
                    </TableCell>
                    <TableCell className="text-right">
                      <AmountText amount={row.net} className="font-medium" muted={small} />
                    </TableCell>
                    <TableCell className={cn("text-right font-mono tabular-nums", small && "text-muted-foreground")}>{size.unit === null ? "—" : lots(row.avgDailyVolume)}</TableCell>
                    <TableCell className="text-right">{row.avgWin ? <AmountText amount={row.avgWin} muted={small} /> : "—"}</TableCell>
                    <TableCell className="text-right">{row.avgLoss ? <AmountText amount={row.avgLoss} muted={small} /> : "—"}</TableCell>
                  </TableRow>
                );
              })}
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
              { value: "net", label: mode === "pips" ? `${(step ?? "pip")[0]!.toUpperCase()}${(step ?? "pip").slice(1)}s` : "Net" },
              { value: "trades", label: "Trades" },
            ]}
          />
        </div>
        <div className="overflow-x-auto">
          <Table className="text-[13px]">
            <TableHeader>
              <TableRow>
                <TableHead className="type-micro text-muted-foreground">Tag</TableHead>
                {rep.symbols.map((p) => (
                  <TableHead key={p} className="type-micro pr-3 text-right text-muted-foreground">
                    {p}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rep.rows.map((row) => (
                <TableRow key={row.value} className="h-10">
                  <TableCell>{row.label}</TableCell>
                  {rep.symbols.map((p) => {
                    const cell = rep.cross[row.value]![p]!;
                    const small = isSmallSample(cell.trades);
                    // Tinted only when the cell has enough trades to mean something (§4).
                    const tint =
                      cross === "net" && cell.trades && !small && !unit.masked && cell.net.r !== null
                        ? resultOf(cell.net.r) === "win"
                          ? "bg-[color-mix(in_srgb,var(--color-laurel)_var(--tint-strength),transparent)]"
                          : resultOf(cell.net.r) === "loss"
                            ? "bg-[color-mix(in_srgb,var(--color-terracotta)_var(--tint-strength),transparent)]"
                            : ""
                        : "";
                    return (
                      <TableCell key={p} className={cn("pr-3 text-right tabular-nums", tint)}>
                        {cell.trades === 0 ? (
                          <span className="text-muted-foreground">—</span>
                        ) : cross === "trades" ? (
                          cell.trades
                        ) : cross === "winRate" ? (
                          <span className={cn(small && "text-muted-foreground")}>
                            <PlainText>{pct(cell.winRatePct)}</PlainText>
                            <span className="type-label ml-1 text-muted-foreground">of {cell.trades}</span>
                          </span>
                        ) : (
                          <span>
                            <AmountText amount={cell.net} muted={small} />
                            <span className="type-label ml-1 text-muted-foreground">· {cell.trades}</span>
                          </span>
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
