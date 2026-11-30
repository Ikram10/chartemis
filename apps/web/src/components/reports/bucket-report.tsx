"use client";

import { useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme, niceAxis, stepOf } from "@/components/charts/chart-theme";
import { axisFor } from "@/components/charts/series-charts";
import { resultOf } from "@/components/result-badge";
import { isSmallSample, SampleSized } from "@/components/sample-size";
import { SegmentedControl } from "@/components/segmented-control";
import { ColumnGlyph } from "@/components/states";
import { TagChip } from "@/components/tag-chip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";
import { unitFor, useLots } from "@/lib/view-mode";
import type { BucketSection, PsychologyView, RepBucket, RepResultSide, RiskView, WinsLossesView } from "@/lib/reports/buckets";
import { AmountText, Figure, pct, PlainText, ratio, shownValue, SignedRText, signedR, useNetLabel, useShownAmountMode } from "./stat-parts";

const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const plural = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;

type Metric = "net" | "winRate" | "avgR" | "trades";

/** Horizontal bars, one per bucket, with a metric picker; buckets under ~10 trades are drawn muted. */
function BucketChart({ id, title, buckets }: { id: string; title: string; buckets: readonly RepBucket[] }) {
  const { mode, base } = useShownAmountMode();
  const unit = unitFor(mode);
  const netLabel = useNetLabel();
  const reducedMotion = useReducedMotion();
  const [metric, setMetric] = useState<Metric>("net");
  const items: { value: Metric; label: string }[] = [
    { value: "net", label: netLabel("Net result") },
    { value: "winRate", label: "Win %" },
    { value: "avgR", label: "Average R (expectancy)" },
    { value: "trades", label: "Trade count" },
  ];
  const label = items.find((i) => i.value === metric)!.label;
  // A bucket with no figure in the metric (no R) has no bar, never a 0 bar that reads as a result.
  const data = buckets.map((b) => {
    const v = metric === "net" ? shownValue(b.net, mode, base) : metric === "winRate" ? b.winRatePct : metric === "avgR" ? b.avgR : b.trades;
    return { label: b.label, v: v ?? 0, missing: v === null, sign: metric === "net" ? (b.net.r ?? 0) : metric === "avgR" ? (b.avgR ?? 0) : 0, trades: b.trades, small: isSmallSample(b.trades) };
  });
  const amount = metric === "net";
  const xAxis = metric === "winRate" ? { domain: [0, 100] as [number, number], ticks: [0, 20, 40, 60, 80, 100] } : amount ? axisFor(unit, data.map((d) => d.v)) : niceAxis(data.map((d) => d.v));
  const fmt = (d: (typeof data)[number]) => (d.missing ? "— no trades with R" : amount ? unit.full(d.v) : metric === "avgR" ? signedR(d.v) : metric === "winRate" ? `${Math.round(d.v)}%` : `${d.v}`);
  const fill = (d: (typeof data)[number]) => {
    if (d.small || d.missing) return colors.axis;
    if (metric === "net" || metric === "avgR") return resultOf(d.sign) === "win" ? colors.win : resultOf(d.sign) === "loss" ? colors.loss : colors.axis;
    return colors.info;
  };
  const height = Math.max(160, data.length * 30 + 40);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Select items={items} value={metric} onValueChange={(v) => v && setMetric(v as Metric)}>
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
      <div id={`${id}-chart`} style={{ height }} role="img" aria-label={`${title}: ${label} for ${data.length} buckets; buckets under 10 trades are muted`}>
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
              tickFormatter={(v: number) => (amount ? unit.tick(v, stepOf(xAxis.ticks)) : metric === "avgR" ? `${v}R` : metric === "winRate" ? `${v}%` : `${v}`)}
            />
            <YAxis type="category" dataKey="label" width={140} tickLine={false} axisLine={false} tick={tick} interval={0} />
            <ReferenceLine x={0} stroke={colors.cursor} />
            <Tooltip
              cursor={{ fill: colors.grid }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
                    <p className="type-micro text-muted-foreground">
                      {p.label} · {plural(p.trades)}
                      {p.small ? " · low sample" : ""}
                    </p>
                    <p className="type-card-title tabular-nums">{fmt(p)}</p>
                  </div>
                );
              }}
            />
            <Bar dataKey="v" radius={[0, chartTheme.bar.radius, chartTheme.bar.radius, 0]} maxBarSize={20} minPointSize={2} isAnimationActive={!reducedMotion}>
              {data.map((d) => (
                <Cell key={d.label} fill={fill(d)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** The bucket table: every figure with its count, greyed under ~10 trades (design-direction §4). */
function BucketTable({ title, buckets }: { title: string; buckets: readonly RepBucket[] }) {
  const netLabel = useNetLabel();
  const lots = useLots();
  return (
    <Table className="text-[13px]" scrollLabel={`${title} table`}>
      <TableHeader>
        <TableRow>
          <TableHead className="type-micro text-muted-foreground">Bucket</TableHead>
          <TableHead className="type-micro text-right text-muted-foreground">Trades</TableHead>
          <TableHead className="type-micro text-right text-muted-foreground">Win %</TableHead>
          <TableHead className="type-micro text-right text-muted-foreground">{netLabel("Net")}</TableHead>
          <TableHead className="type-micro text-right text-muted-foreground">Average R</TableHead>
          <TableHead className="type-micro text-right text-muted-foreground">Profit factor (R)</TableHead>
          <TableHead className="type-micro text-right text-muted-foreground">Lots</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {buckets.map((b) => {
          const small = isSmallSample(b.trades);
          return (
            <TableRow key={b.key} className="h-10">
              <TableCell className={cn(b.none && "text-muted-foreground")}>{b.label}</TableCell>
              <TableCell className="text-right tabular-nums">
                {b.trades}
                {b.withR !== b.trades && b.trades ? <span className="type-label ml-1 text-muted-foreground">({b.withR} with R)</span> : null}
              </TableCell>
              <TableCell className="text-right">
                {b.trades ? (
                  <SampleSized trades={b.trades} className="justify-end">
                    <PlainText>{pct(b.winRatePct)}</PlainText>
                  </SampleSized>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="text-right">{b.trades ? <AmountText amount={b.net} muted={small} /> : <span className="text-muted-foreground">—</span>}</TableCell>
              <TableCell className="text-right">{b.trades ? <SignedRText value={b.avgR} bySign muted={small} /> : <span className="text-muted-foreground">—</span>}</TableCell>
              <TableCell className="text-right">
                {!b.trades ? (
                  <span className="text-muted-foreground">—</span>
                ) : b.profitFactor === null ? (
                  <span className="type-label text-muted-foreground">— no losses</span>
                ) : (
                  <PlainText className={cn(small && "text-muted-foreground")}>{ratio(b.profitFactor)}</PlainText>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">{lots(b.volume)}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function Section({ section }: { section: BucketSection }) {
  const [variant, setVariant] = useState(section.variants?.[0]?.id ?? "");
  const buckets = section.variants?.find((v) => v.id === variant)?.buckets ?? section.buckets;
  const traded = buckets.filter((b) => b.trades > 0);
  const byR = traded.filter((b) => b.net.r !== null).sort((a, b) => b.net.r! - a.net.r!);
  return (
    <section aria-labelledby={`${section.id}-title`} className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={`${section.id}-title`} className="type-card-title">
            {section.title}
          </h2>
          {section.description ? <p className="type-label text-muted-foreground">{section.description}</p> : null}
        </div>
        {section.variants ? (
          <SegmentedControl label={`${section.title}: bucket size`} value={variant} onValueChange={setVariant} options={section.variants.map((v) => ({ value: v.id, label: v.label }))} />
        ) : null}
      </div>
      {byR.length > 1 ? (
        <p className="type-label text-muted-foreground">
          Best by net R: <span className="font-medium text-foreground">{byR[0]!.label}</span> ({plural(byR[0]!.trades)}) · lowest: <span className="font-medium text-foreground">{byR.at(-1)!.label}</span> ({plural(byR.at(-1)!.trades)})
        </p>
      ) : null}
      {traded.length ? (
        <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <BucketChart id={section.id} title={section.title} buckets={buckets} />
          <BucketTable title={section.title} buckets={buckets} />
        </div>
      ) : (
        <p className="type-label text-muted-foreground">No trades in this period.</p>
      )}
    </section>
  );
}

/** A report made of bucket cards (Day & Time, Symbols, Mood & psychology). */
export function BucketReport({ sections, intro }: { sections: readonly BucketSection[]; intro?: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      {intro}
      {sections.map((s) => (
        <Section key={s.id} section={s} />
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------------- Risk --------------------------------------------------------------------- */

/** Risk (5D): R, size and risk bands, and how often your risk rules held (Q120, Q64). */
export function RiskReport({ view }: { view: RiskView }) {
  const a = view.adherence;
  const stop = a.daysPastStop;
  return (
    <BucketReport
      sections={view.sections}
      intro={
        <section aria-labelledby="risk-rules" className="card-surface flex flex-col gap-4 p-5">
          <h2 id="risk-rules" className="type-card-title">
            Your risk rules
          </h2>
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
            <Figure label="Trades above your risk cap" definition="Graded trades whose planned risk was above the cap they were graded against. Exactly on the cap is within it. A warning, never a block (Q120).">
              <span className={cn("tabular-nums", a.above ? "text-crimson" : undefined)}>{a.above?.trades ?? 0}</span>
              <span className="type-label ml-1 font-normal text-muted-foreground">of {a.checked} checked</span>
            </Figure>
            <Figure label="Their net R">{a.above ? <SignedRText value={a.above.net.r} bySign muted={isSmallSample(a.above.trades)} /> : <span className="text-muted-foreground">—</span>}</Figure>
            <Figure label="Not checked" definition="Trades not graded yet, or whose risk or cap is unknown.">
              <span className="tabular-nums">{a.unchecked}</span>
            </Figure>
            <Figure label="Days past your daily stop" definition="Trading days whose worst realised dip went beyond your daily stop, % of the day's starting balance. Exactly on the stop is within it.">
              {stop ? (
                <>
                  <span className={cn("tabular-nums", stop.past.length ? "text-crimson" : undefined)}>{stop.past.length}</span>
                  <span className="type-label ml-1 font-normal text-muted-foreground">
                    of {stop.decided} days · stop −{Math.abs(stop.dailyStopPct)}%
                  </span>
                </>
              ) : (
                <span className="type-label text-muted-foreground">— no daily stop to compare</span>
              )}
            </Figure>
          </dl>
          {stop?.past.length ? (
            <ul className="type-label flex flex-wrap gap-3 text-muted-foreground">
              {stop.past.map((d) => (
                <li key={d.label} className="tabular-nums">
                  {d.label} · −{Math.abs(d.pct).toFixed(2)}%
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      }
    />
  );
}

/* ------------------------------------------------------------------ Wins vs Losses ---------------------------------------------------------------- */

const SIDES = [
  { key: "win", title: "Winners" },
  { key: "breakeven", title: "Breakevens" },
  { key: "loss", title: "Losers" },
] as const;

const hold = (m: number | null) => (m === null ? "—" : m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`);

function ShareList({ shares, tag }: { shares: RepResultSide["bySession"]; tag?: boolean }) {
  if (!shares.length) return <span className="type-label text-muted-foreground">—</span>;
  return (
    <ul className="flex flex-col gap-1">
      {shares.slice(0, 4).map((s) => (
        <li key={s.label} className="flex items-center justify-between gap-3 text-sm">
          {tag ? <TagChip category="mistakes" value={s.label} /> : <span>{s.label}</span>}
          <span className="type-label tabular-nums text-muted-foreground">
            {s.trades} · {Math.round(s.pct)}%
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Wins vs Losses (5D, proposed at Checkpoint A): the same figures for winners, breakevens and losers,
 * decided on net R with each trade's own breakeven. A trade with no R sits on no side.
 */
export function WinsLossesReport({ view }: { view: WinsLossesView }) {
  const lots = useLots();
  const rows: { label: string; definition?: string; cell: (s: RepResultSide) => ReactNode }[] = [
    { label: "Trades", cell: (s) => <span className="tabular-nums">{s.trades}</span> },
    { label: "Net", cell: (s) => (s.net ? <AmountText amount={s.net} muted={isSmallSample(s.trades)} /> : <span className="text-muted-foreground">—</span>) },
    { label: "Average", cell: (s) => (s.avg ? <AmountText amount={s.avg} muted={isSmallSample(s.trades)} /> : <span className="text-muted-foreground">—</span>) },
    { label: "Average hold", cell: (s) => <span className="tabular-nums">{hold(s.avgHoldMin)}</span> },
    { label: "Average size", cell: (s) => <span className="tabular-nums">{s.avgLots === null ? "—" : lots(s.avgLots)}</span> },
    {
      label: "Average planned R",
      definition: "Target ÷ stop distance, over the trades with both.",
      cell: (s) =>
        s.avgPlannedR === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className="tabular-nums">
            {s.avgPlannedR.toFixed(2)}R<span className="type-label ml-1 text-muted-foreground">of {s.plannedRTrades}</span>
          </span>
        ),
    },
    { label: "Session", cell: (s) => <ShareList shares={s.bySession} /> },
    { label: "Execution window", cell: (s) => <ShareList shares={s.byWindow} /> },
    { label: "Model", cell: (s) => <ShareList shares={s.byModel} /> },
    { label: "Day of the week", cell: (s) => <ShareList shares={s.byWeekday} /> },
    { label: "Most frequent mistakes", cell: (s) => <ShareList shares={s.topMistakes} tag /> },
  ];
  return (
    <section aria-labelledby="wins-losses" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="wins-losses" className="type-card-title">
        Winners, breakevens and losers
      </h2>
      <p className="type-label text-muted-foreground">
        Decided on each trade&rsquo;s net R with its account&rsquo;s breakeven threshold. Shares are of each side&rsquo;s trades.
        {view.noR ? ` ${plural(view.noR)} with no R (no stop) ${view.noR === 1 ? "sits" : "sit"} on no side.` : ""}
      </p>
      <Table className="text-[13px]" scrollLabel="Winners, breakevens and losers table">
        <TableHeader>
          <TableRow>
            <TableHead className="type-micro text-muted-foreground">Figure</TableHead>
            {SIDES.map((s) => (
              <TableHead key={s.key} className="type-micro text-muted-foreground">
                {s.title}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.label} className="align-top">
              <TableCell className="py-2.5 text-muted-foreground" title={r.definition}>
                {r.label}
              </TableCell>
              {SIDES.map((s) => (
                <TableCell key={s.key} className={cn("py-2.5", isSmallSample(view[s.key].trades) && "text-muted-foreground")}>
                  {r.cell(view[s.key])}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {SIDES.some((s) => view[s.key].trades > 0 && isSmallSample(view[s.key].trades)) ? <p className="type-label text-muted-foreground">A side under 10 trades is greyed.</p> : null}
    </section>
  );
}

/* --------------------------------------------------------------- Mood & psychology --------------------------------------------------------------- */

export function PsychologyReport({ view }: { view: PsychologyView }) {
  if (!view.recorded)
    return (
      <div className="card-surface flex flex-col items-center gap-3 px-6 py-14 text-center">
        <ColumnGlyph size={48} className="text-bronze" />
        <p className="type-card-title">No mood recorded yet</p>
        <p className="type-label max-w-md text-muted-foreground">Record your mood, sleep and confidence when you close your day, and tag an emotion when you grade a trade. This report then shows your results by each.</p>
      </div>
    );
  return (
    <BucketReport
      sections={view.sections}
      intro={
        <p className="type-label text-muted-foreground">
          {view.recorded} of {plural(view.trades)} have a score or an emotion recorded. Scores are your day&rsquo;s, so every trade that day shares them.
        </p>
      }
    />
  );
}
