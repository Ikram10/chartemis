"use client";

import { usePageSize } from "@/components/steps-context";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme, niceAxis, stepOf } from "@/components/charts/chart-theme";
import { axisFor } from "@/components/charts/series-charts";
import { isSmallSample, LowSamplePill } from "@/components/sample-size";
import { SegmentedControl } from "@/components/segmented-control";
import { TagChip } from "@/components/tag-chip";
import { buttonVariants } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatPlannedR, shownSign } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MASK, unitIn, useLots, useViewMode } from "@/lib/view-mode";
import type { BucketSection, PsychologyView, RepBucket, RepResultSide, RiskView, WinsLossesView } from "@/lib/reports/buckets";
import { useROnly } from "./reports-context";
import { AmountText, Figure, pct, PlainText, ratio, shownValue, SignedRText, signedR, useNetLabel, useShownAmountMode } from "./stat-parts";

const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const plural = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;

/**
 * One R range for every bucket chart on a page (V1.2 P2-c, the backtest Stats tab): each chart's axis also
 * spans these extremes, so a bar in one section compares with a bar in another. Net R and average R only.
 */
type SharedRange = { readonly net: readonly number[]; readonly avgR: readonly number[] };
const SharedRangeContext = createContext<SharedRange | null>(null);

export function SharedBucketRange({ sections, children }: { sections: readonly BucketSection[]; children: ReactNode }) {
  const range = useMemo<SharedRange>(() => {
    const all = sections.flatMap((s) => [...s.buckets, ...(s.variants ?? []).flatMap((v) => v.buckets)]).filter((b) => b.trades > 0);
    const ends = (vs: readonly number[]) => (vs.length ? [Math.min(...vs), Math.max(...vs)] : []);
    return { net: ends(all.flatMap((b) => (b.net.r === null ? [] : [b.net.r]))), avgR: ends(all.flatMap((b) => (b.avgR === null ? [] : [b.avgR]))) };
  }, [sections]);
  return <SharedRangeContext.Provider value={range}>{children}</SharedRangeContext.Provider>;
}

/** A bucket name on the chart's axis, cut to one line with an ellipsis; the full name is its tooltip and the table's. */
const AXIS_CHARS = 22;
function BucketTick({ x, y, payload }: { x?: number; y?: number; payload?: { value: string } }) {
  const full = payload?.value ?? "";
  const cut = full.length > AXIS_CHARS ? `${full.slice(0, AXIS_CHARS - 1).trimEnd()}…` : full;
  return (
    <text x={x} y={y} dy={4} textAnchor="end" fill={tick.fill} fontSize={tick.fontSize}>
      {cut !== full ? <title>{full}</title> : null}
      {cut}
    </text>
  );
}

type Metric = "net" | "winRate" | "avgR" | "trades";

/** A bucket's label as shown: a lots band is formatted here and masked in privacy (Q49). */
function useBucketLabel(section: BucketSection) {
  const mode = useViewMode((s) => s.mode);
  return (b: RepBucket, index: number) => {
    if (!section.lots || !b.range) return b.label;
    if (mode === "privacy") return `Size band ${index + 1}`;
    const { lo, hi } = b.range;
    const unit = section.unit ?? "lot";
    // Lots keep two decimals; whole contracts and shares read as whole numbers.
    const d = unit === "lot" || !Number.isInteger(lo) || !Number.isInteger(hi) ? 2 : 0;
    const units = lo === hi && hi === 1 && d === 0 ? unit : `${unit}s`;
    return lo === hi ? `${lo.toFixed(d)} ${units}` : `${lo.toFixed(d)}–${hi.toFixed(d)} ${units}`;
  };
}

/** Horizontal bars, one per bucket; coloured by the sign shown (Q76), greyed under ~10 trades with a loss outline kept. */
function BucketChart({ title, buckets, metric, labelOf }: { title: string; buckets: readonly RepBucket[]; metric: Metric; labelOf: (b: RepBucket, i: number) => string }) {
  const { mode, base, step, currency } = useShownAmountMode();
  const unit = unitIn(mode, step, { currency });
  // A bucket with no figure in the metric (no trades, or no R) has no bar, never a 0 bar that reads as a result.
  const data = buckets.map((b, i) => {
    const raw = metric === "net" ? (b.trades ? shownValue(b.net, mode, base) : null) : metric === "winRate" ? b.winRatePct : metric === "avgR" ? b.avgR : b.trades;
    const v = raw ?? 0;
    return { label: labelOf(b, i), v, missing: raw === null, sign: shownSign(v), trades: b.trades, small: isSmallSample(b.trades), breakeven: b.key === "be" };
  });
  const amount = metric === "net";
  const shared = useContext(SharedRangeContext);
  // The page's shared R range joins this chart's own values (net only when it reads in R).
  const extra = !shared ? [] : metric === "avgR" ? shared.avgR : amount && unit.mode === "r" ? shared.net : [];
  const values = [...data.map((d) => d.v), ...extra];
  const xAxis = metric === "winRate" ? { domain: [0, 100] as [number, number], ticks: [0, 20, 40, 60, 80, 100] } : amount ? axisFor(unit, values) : niceAxis(values);
  const fmt = (d: (typeof data)[number]) => (d.missing ? (d.trades ? "— no trades with R" : "No trades") : amount ? unit.full(d.v) : metric === "avgR" ? signedR(d.v) : metric === "winRate" ? `${Math.round(d.v)}%` : `${d.v}`);
  const signed = metric === "net" || metric === "avgR";
  const fill = (d: (typeof data)[number]) => {
    if (d.missing) return colors.axis;
    if (signed) return d.breakeven ? colors.axis : d.sign > 0 ? colors.win : d.sign < 0 ? colors.loss : colors.axis;
    return colors.info;
  };
  // Under ~10 trades a bar keeps its colour but fades, so it reads lighter than a full one in both themes (§4).
  const fillOpacity = (d: (typeof data)[number]) => (d.small && !d.missing ? 0.3 : 1);
  // A greyed bar keeps its sign as a full-colour outline (laurel or terracotta); the breakeven band stays neutral.
  const stroke = (d: (typeof data)[number]) => (signed && d.small && !d.missing && !d.breakeven && d.sign !== 0 ? (d.sign > 0 ? colors.win : colors.loss) : undefined);
  const height = Math.max(160, data.length * 30 + 40);
  return (
    <div style={{ height }} role="img" aria-label={`${title}: ${metric === "net" ? "net result" : metric === "winRate" ? "win rate" : metric === "avgR" ? "average R" : "trade count"} for ${data.length} buckets; buckets under 10 trades are muted`}>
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
          <YAxis type="category" dataKey="label" width={160} tickLine={false} axisLine={false} tick={<BucketTick />} interval={0} />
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
                    {p.small && p.trades ? " · low sample" : ""}
                  </p>
                  <p className="type-card-title tabular-nums">{fmt(p)}</p>
                </div>
              );
            }}
          />
          <Bar dataKey="v" radius={[0, chartTheme.bar.radius, chartTheme.bar.radius, 0]} maxBarSize={20} isAnimationActive={false}>
            {data.map((d) => (
              <Cell key={d.label} fill={fill(d)} fillOpacity={fillOpacity(d)} stroke={stroke(d)} strokeWidth={stroke(d) ? 2 : 0} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** The bucket table: every figure greyed under ~10 trades with its count; the card's one Low sample pill says why (V1.1 P0-5). */
function BucketTable({ section, buckets, labelOf }: { section: BucketSection; buckets: readonly RepBucket[]; labelOf: (b: RepBucket, i: number) => string }) {
  const netLabel = useNetLabel();
  const size = usePageSize();
  const lots = useLots(size.format);
  // A backtest page reads in R only: lots there are sized on a notional balance (6C).
  const showLots = !useROnly();
  const dash = <span className="text-muted-foreground">—</span>;
  return (
    <Table className="text-[13px]" scrollLabel={`${section.title} table`}>
      <TableHeader>
        <TableRow>
          <TableHead className="type-micro text-muted-foreground">{section.column}</TableHead>
          <TableHead className="type-micro text-right text-muted-foreground">Trades</TableHead>
          {section.byResult ? null : <TableHead className="type-micro text-right text-muted-foreground">Win rate</TableHead>}
          <TableHead className="type-micro text-right text-muted-foreground">{netLabel("Net")}</TableHead>
          <TableHead className="type-micro text-right text-muted-foreground">Average R</TableHead>
          {section.byResult ? null : <TableHead className="type-micro text-right text-muted-foreground">{showLots ? "Profit factor (R)" : "Profit factor"}</TableHead>}
          {showLots ? <TableHead className="type-micro text-right text-muted-foreground">{size.unit ? `${size.units[0]!.toUpperCase()}${size.units.slice(1)}` : "Size"}</TableHead> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {buckets.map((b, i) => {
          const small = isSmallSample(b.trades);
          return (
            <TableRow key={b.key} className="h-10">
              <TableCell>
                <span className="flex items-center gap-2">
                  <span className={cn((b.none || !b.trades) && "text-muted-foreground")}>
                    {labelOf(b, i)}
                  </span>
                  {/* The greying is visual; a screen reader hears it with the row (V1.2 P2-c). */}
                  {small && b.trades ? <span className="sr-only">(low sample)</span> : null}
                </span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {b.trades}
                {b.withR !== b.trades && b.trades ? <span className="type-label ml-1 text-muted-foreground">({b.withR} with R)</span> : null}
              </TableCell>
              {section.byResult ? null : <TableCell className="text-right">{b.trades ? <PlainText className={cn(small && "text-muted-foreground")}>{pct(b.winRatePct)}</PlainText> : dash}</TableCell>}
              <TableCell className="text-right">{b.trades ? <AmountText amount={b.net} muted={small} /> : dash}</TableCell>
              <TableCell className="text-right">{b.trades ? <SignedRText value={b.avgR} bySign muted={small} /> : dash}</TableCell>
              {section.byResult ? null : <TableCell className="text-right">
                {!b.trades ? dash : b.profitFactor === null ? <span className="type-label text-muted-foreground">— no losses</span> : <PlainText className={cn(small && "text-muted-foreground")}>{ratio(b.profitFactor)}</PlainText>}
              </TableCell>}
              {showLots ? <TableCell className="text-right tabular-nums">{b.trades && size.unit ? lots(b.volume) : dash}</TableCell> : null}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** `compact`: chart beside the table from 1440px, not 1536 (the backtest Stats page, V1.2 P1). */
function Section({ section, compact = false, showLowSample = false }: { section: BucketSection; compact?: boolean; showLowSample?: boolean }) {
  const netLabel = useNetLabel();
  const [variant, setVariant] = useState(section.variants?.[0]?.id ?? "");
  const [metric, setMetric] = useState<Metric>("net");
  const labelOf = useBucketLabel(section);
  const buckets = section.variants?.find((v) => v.id === variant)?.buckets ?? section.buckets;
  const traded = buckets.filter((b) => b.trades > 0);
  if (section.hideIfSingle && traded.length < 2) return null;
  const items: { value: Metric; label: string }[] = [
    { value: "net", label: netLabel("Net result") },
    ...(section.byResult ? [] : [{ value: "winRate" as const, label: "Win rate" }]),
    { value: "avgR", label: "Average R (expectancy)" },
    { value: "trades", label: "Trade count" },
  ];
  return (
    <section aria-labelledby={`${section.id}-title`} className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`${section.id}-title`} className="type-card-title">
              {section.title}
            </h2>
            {showLowSample && traded.some((b) => isSmallSample(b.trades)) ? (
              <LowSamplePill
                text={`${traded.filter((b) => isSmallSample(b.trades)).length} of ${traded.length} ${traded.length === 1 ? "bucket has" : "buckets have"} fewer than 10 trades; their figures are greyed.`}
              />
            ) : null}
          </div>
          {section.description ? <p className="type-label text-muted-foreground">{section.description}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {section.variants ? <SegmentedControl label={`${section.title}: bucket size`} value={variant} onValueChange={setVariant} options={section.variants.map((v) => ({ value: v.id, label: v.label }))} /> : null}
          {traded.length ? (
            <Select items={items} value={metric} onValueChange={(v) => v && setMetric(v as Metric)}>
              <SelectTrigger aria-label={`${section.title}: chart metric`} className="h-8 w-56">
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
          ) : null}
        </div>
      </div>
      {traded.length ? (
        <div className={cn("grid grid-cols-1 gap-6", compact ? "min-[1440px]:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]" : "2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]")}>
          <BucketChart title={section.title} buckets={buckets} metric={metric} labelOf={labelOf} />
          <BucketTable section={section} buckets={buckets} labelOf={labelOf} />
        </div>
      ) : (
        <p className="type-label text-muted-foreground">No trades in this period.</p>
      )}
    </section>
  );
}

/** One headline card: the bucket, its figure and its count; greyed under ~10 trades. */
function HeadlineCard({ label, bucket, name, hero = false, countShown = false, children }: { label: string; bucket: RepBucket; name: string; hero?: boolean; countShown?: boolean; children: ReactNode }) {
  const small = isSmallSample(bucket.trades);
  return (
    // The hero card leads even on a small sample: its name stays full colour, only the figures grey.
    <section aria-label={label} className="card-surface flex flex-col gap-1.5 p-5">
      <p className="type-label text-muted-foreground">{label}</p>
      <p className={cn("text-base font-semibold", small && !hero && "text-muted-foreground")}>{name}</p>
      <div className={cn(hero ? "type-kpi-hero" : "type-kpi")}>{children}</div>
      <p className="type-label flex items-center gap-2 text-muted-foreground">
        {countShown ? null : plural(bucket.trades)}
      </p>
    </section>
  );
}

/**
 * The headline row of a bucket report (as the tag reports, `7ccc672c`): the best bucket by net R as
 * the page's one hero, then the lowest, the most active and the best win rate. Only buckets with an
 * R are ranked by result; each card carries its count and is greyed under ~10 trades.
 */
function Headline({ section }: { section: BucketSection }) {
  const labelOf = useBucketLabel(section);
  const indexed = section.buckets.map((b, i) => ({ b, name: labelOf(b, i) })).filter((x) => x.b.trades > 0 && !x.b.none);
  const withR = indexed.filter((x) => x.b.net.r !== null);
  if (withR.length < 2) return null;
  const byNet = [...withR].sort((x, y) => y.b.net.r! - x.b.net.r!);
  const active = [...indexed].sort((x, y) => y.b.trades - x.b.trades || (y.b.net.r ?? 0) - (x.b.net.r ?? 0))[0]!;
  const rated = withR.filter((x) => x.b.winRatePct !== null).sort((x, y) => y.b.winRatePct! - x.b.winRatePct! || y.b.trades - x.b.trades)[0];
  const best = byNet[0]!;
  const lowest = byNet.at(-1)!;
  return (
    <div className={cn("grid grid-cols-1 gap-6 sm:grid-cols-2", section.byResult ? "xl:grid-cols-3" : "xl:grid-cols-4")} role="group" aria-label={`${section.title}: headline`}>
      <HeadlineCard label="Best by net R" bucket={best.b} name={best.name} hero>
        <AmountText amount={best.b.net} muted={isSmallSample(best.b.trades)} />
      </HeadlineCard>
      <HeadlineCard label="Lowest by net R" bucket={lowest.b} name={lowest.name}>
        <AmountText amount={lowest.b.net} muted={isSmallSample(lowest.b.trades)} />
      </HeadlineCard>
      <HeadlineCard label="Most active" bucket={active.b} name={active.name} countShown>
        <span className={cn("tabular-nums", isSmallSample(active.b.trades) && "text-muted-foreground")}>{plural(active.b.trades)}</span>
      </HeadlineCard>
      {rated && !section.byResult ? (
        <HeadlineCard label="Best win rate" bucket={rated.b} name={rated.name}>
          <PlainText className={cn(isSmallSample(rated.b.trades) && "text-muted-foreground")}>{pct(rated.b.winRatePct)}</PlainText>
        </HeadlineCard>
      ) : null}
    </div>
  );
}

/** A report made of bucket cards (Day & Time, Symbols, Risk, Mood & psychology), headed by its first card's ranking. */
export function BucketReport({ sections, intro, headline = sections[0]?.id, compact = false }: { sections: readonly BucketSection[]; intro?: ReactNode; headline?: string | null; compact?: boolean }) {
  const lead = sections.find((s) => s.id === headline);
  const shownSections = sections.filter((s) => !(s.hideIfSingle && s.buckets.filter((b) => b.trades > 0).length < 2));
  const hasLowSample = shownSections.some((s) => s.buckets.some((b) => b.trades > 0 && isSmallSample(b.trades)));
  return (
    <div className="flex flex-col gap-6">
      {hasLowSample ? (
        <div className="flex flex-wrap items-center gap-2">
          <LowSamplePill text="Buckets with fewer than 10 trades have their figures greyed." />
          <span className="type-label text-muted-foreground">Figures from fewer than 10 trades are greyed.</span>
        </div>
      ) : null}
      {lead ? <Headline section={lead} /> : null}
      {intro}
      {sections.map((s) => (
        <Section key={s.id} section={s} compact={compact} />
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------------- Risk --------------------------------------------------------------------- */

/** Risk (5D): how often your risk rules held (Q120, Q64), then R, cap and size bands. */
export function RiskReport({ view }: { view: RiskView }) {
  const mode = useViewMode((s) => s.mode);
  const a = view.adherence;
  const stop = a.daysPastStop;
  // Ranking R bands by net says nothing (the best band always wins), so Risk leads with your rules.
  return (
    <BucketReport
      sections={view.sections}
      headline={null}
      intro={
        <section aria-labelledby="risk-rules" className="card-surface flex flex-col gap-4 p-5">
          <h2 id="risk-rules" className="type-card-title">
            Your risk rules
          </h2>
          <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
            <Figure label="Trades above your risk cap" definition="Graded trades whose planned risk was above the cap they were graded against. Exactly on the cap is within it. A warning, never a block.">
              <span className={cn("type-kpi-hero tabular-nums", a.above ? "text-crimson" : undefined)}>{a.above?.trades ?? 0}</span>
              <span className="type-label ml-1 font-normal text-muted-foreground">of {a.checked} checked</span>
            </Figure>
            {a.above ? (
              <Figure label="Their net R">
                <SignedRText value={a.above.net.r} bySign muted={isSmallSample(a.above.trades)} />
              </Figure>
            ) : null}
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
            <ul className="type-label flex flex-wrap gap-3 text-muted-foreground" aria-label="Days past your daily stop">
              {stop.past.map((d) => (
                // A dip is a % of balance: hidden in privacy (Q49).
                <li key={d.label} className="tabular-nums">
                  {d.label} · {mode === "privacy" ? MASK : `−${Math.abs(d.pct).toFixed(2)}%`}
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

function ShareList({ shares, tag, muted }: { shares: RepResultSide["bySession"]; tag?: boolean; muted?: boolean }) {
  if (!shares.length) return <span className="text-muted-foreground">—</span>;
  return (
    <ul className="flex flex-col gap-1">
      {shares.slice(0, 4).map((s) => (
        <li key={s.label} className="flex items-start justify-between gap-3">
          {/* A small side's chips stay quiet: the ochre chip would be the loudest thing on a greyed column. */}
          {tag && !muted ? <TagChip category="mistakes" value={s.label} /> : <span>{s.label}</span>}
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
  // Lots to two decimals; whole contracts and shares as whole numbers (masked in privacy).
  const lots = useLots((n) => (view.sizeUnit && view.sizeUnit !== "lot" && Number.isInteger(n) ? String(n) : n.toFixed(2)));
  const ratioR = view.win.avg?.r !== null && view.win.avg && view.loss.avg?.r ? view.win.avg.r! / Math.abs(view.loss.avg.r) : null;
  const smallRatio = isSmallSample(view.win.trades) || isSmallSample(view.loss.trades);
  const rows: { label: string; definition?: string; cell: (s: RepResultSide, small: boolean) => ReactNode }[] = [
    { label: "Trades", cell: (s) => <span className="tabular-nums">{s.trades}</span> },
    { label: "Net", cell: (s, small) => (s.net ? <AmountText amount={s.net} muted={small} /> : <span className="text-muted-foreground">—</span>) },
    { label: "Average", cell: (s, small) => (s.avg ? <AmountText amount={s.avg} muted={small} /> : <span className="text-muted-foreground">—</span>) },
    { label: "Average hold", cell: (s) => <span className="tabular-nums">{hold(s.avgHoldMin)}</span> },
    {
      label: "Average size",
      ...(view.sizeUnit === null ? { definition: "Not shown: your trades are sized in different units (lots, contracts or shares), which aren't averaged together." } : {}),
      cell: (s) => <span className="tabular-nums">{s.avgLots === null ? "—" : `${lots(s.avgLots)} ${view.sizeUnit ?? "lot"}s`}</span>,
    },
    {
      label: "Average planned R",
      definition: "Target ÷ stop distance, over the trades with both.",
      cell: (s) =>
        s.avgPlannedR === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className="tabular-nums">
            {formatPlannedR(s.avgPlannedR)}<span className="type-label ml-1 text-muted-foreground">of {s.plannedRTrades}</span>
          </span>
        ),
    },
    { label: "Session", cell: (s) => <ShareList shares={s.bySession} /> },
    { label: "Execution window", cell: (s) => <ShareList shares={s.byWindow} /> },
    { label: "Model", cell: (s) => <ShareList shares={s.byModel} /> },
    { label: "Day closed", cell: (s) => <ShareList shares={s.byWeekday} /> },
    { label: "Most frequent mistakes", cell: (s, small) => <ShareList shares={s.topMistakes} tag muted={small} /> },
  ];
  return (
    <div className="flex max-w-[1600px] flex-col gap-6">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        <section aria-label="Average win ÷ average loss" className="card-surface flex flex-col gap-1.5 p-5">
          <p className="type-label text-muted-foreground">Average win ÷ average loss (R)</p>
          <p className={cn("type-kpi-hero tabular-nums", smallRatio && "text-muted-foreground")}>{ratioR === null ? "—" : ratio(ratioR)}</p>
          <p className="type-label flex items-center gap-2 text-muted-foreground">
            {plural(view.win.trades)} won · {plural(view.loss.trades)} lost
          </p>
        </section>
        {SIDES.map((s) => {
          const side = view[s.key];
          const small = isSmallSample(side.trades);
          return (
            <section key={s.key} aria-label={s.title} className="card-surface flex flex-col gap-1.5 p-5">
              <p className="type-label text-muted-foreground">{s.title}, net</p>
              <div className="type-kpi">{side.net ? <AmountText amount={side.net} muted={small} /> : <span className="text-muted-foreground">—</span>}</div>
              <p className="type-label flex items-center gap-2 text-muted-foreground">
                {plural(side.trades)}
              </p>
            </section>
          );
        })}
      </div>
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
              <TableRow key={r.label}>
                <TableCell className="py-2.5 align-top text-muted-foreground" title={r.definition}>
                  {r.label}
                </TableCell>
                {SIDES.map((s) => {
                  const small = isSmallSample(view[s.key].trades);
                  return (
                    <TableCell key={s.key} className={cn("py-2.5 align-top", small && "text-muted-foreground")}>
                      {r.cell(view[s.key], small)}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {SIDES.some((s) => view[s.key].trades > 0 && isSmallSample(view[s.key].trades)) ? <LowSamplePill text="A side from fewer than 10 trades is greyed." /> : null}
      </section>
    </div>
  );
}

/* --------------------------------------------------------------- Mood & psychology --------------------------------------------------------------- */

export function PsychologyReport({ view, closeHref, sample = false }: { view: PsychologyView; closeHref: string; sample?: boolean }) {
  if (!view.recorded)
    return (
      <div className="card-surface flex flex-col items-center gap-3 px-6 py-14 text-center">
        <p className="type-card-title">No mood recorded yet</p>
        <p className="type-label max-w-md text-muted-foreground">Record your mood, sleep and confidence when you close your day, and tag an emotion when you grade a trade. This report then shows your results by each.</p>
        <Link href={closeHref as Route} className={buttonVariants({ variant: "default" })}>
          Close today
        </Link>
      </div>
    );
  return (
    <BucketReport
      sections={view.sections}
      intro={
        <p className="type-label text-muted-foreground">
          {sample ? <span className="type-micro mr-2 rounded-sm bg-raised px-1.5 py-0.5 text-muted-foreground">Sample values, not from a journal</span> : null}
          {view.recorded} of {plural(view.trades)} have a score or an emotion recorded. Scores are your day&rsquo;s, so every trade that day shares them.
        </p>
      }
    />
  );
}
