"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef } from "react";
import { Area, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme, rAxis, stepOf } from "@/components/charts/chart-theme";
import { huntLineEnd } from "@/components/charts/hunt-line-end";
import { BucketReport, SharedBucketRange } from "@/components/reports/bucket-report";
import { ModelRules } from "@/components/reports/models-report";
import { ROnly } from "@/components/reports/reports-context";
import { SignedRText } from "@/components/reports/stat-parts";
import { isSmallSample, LowSamplePill } from "@/components/sample-size";
import type { BtExcursion, BtGrid, BtStatsView } from "@/lib/backtest/stats";
import { formatR } from "@/lib/format";
import type { BucketSection, RepBucket } from "@/lib/reports/buckets";
import { unitFor } from "@/lib/view-mode";
import type { CohortPick } from "@/lib/backtest/view";
import { tagLabel } from "@/lib/tags/label";
import { cn } from "@/lib/utils";
import { AllLoggedLine, Fig, FigureRow } from "./backtest-lab";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const R = unitFor("r");
const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const trades = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;

/** Trades · Stats on a session's page (6C): each its own route, drawn once in the session's layout so focus stays on the tab. */
export function SessionTabs({ base, id }: { base: string; id: string }) {
  const active = usePathname().endsWith("/stats") ? "stats" : "trades";
  const tab = (key: "trades" | "stats", href: string, label: string) => (
    <Link
      href={href as Route}
      aria-current={active === key ? "page" : undefined}
      className={cn(
        "inline-flex h-8 items-center rounded-sm px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active === key ? "segment-active" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Session" className="flex self-start rounded-md bg-raised p-1">
      {tab("trades", `${base}/${id}`, "Trades")}
      {tab("stats", `${base}/${id}/stats`, "Stats")}
    </nav>
  );
}

/** The rule sets a cohort Stats page can show, as links (the active one marked). */
export function CohortPicker({ options, focusOnArrival = true, label = "Rule sets" }: { options: readonly { key: string; label: string; href: string; active: boolean }[]; focusOnArrival?: boolean; label?: string }) {
  const activeRef = useRef<HTMLAnchorElement>(null);
  // Arriving from Backtesting (View stats), focus starts on the set shown, not at the top of the shell (ux-reviewer).
  useEffect(() => {
    // Not inside a session's Stats tab, where focus stays on the tab (Q194).
    if (focusOnArrival && document.activeElement === document.body) activeRef.current?.focus({ preventScroll: true });
  }, [focusOnArrival]);
  if (options.length < 2) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap gap-1 self-start rounded-md bg-raised p-1">
      {options.map((o) => (
        <Link
          key={o.key}
          ref={o.active ? activeRef : undefined}
          href={o.href as Route}
          aria-current={o.active ? "page" : undefined}
          className={cn(
            "inline-flex h-8 items-center rounded-sm px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
            o.active ? "segment-active" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}

/** "Every figure counts the 12 trades graded on the model's rules. Counted apart: 2 discretionary, 1 not graded yet." (that one a link to grade it). */
function CountsNote({ c, ruleSets, notGradedHref }: { c: BtStatsView["counts"]; ruleSets: number; notGradedHref?: string | null }) {
  const noR = c.withoutR ? ` ${trades(c.withoutR)} without R (no usable stop) count here but in no R figure.` : "";
  const sets = ruleSets > 1 ? ` They span ${ruleSets} rule sets, pooled here.` : "";
  const notGraded = c.notGraded ? `${c.notGraded} not graded yet` : null;
  return (
    <p className="type-label text-muted-foreground">
      {`Every figure counts the ${trades(c.ruleFollowing)} graded on the model's rules.${sets}`}
      {c.discretionary || notGraded ? " Counted apart: " : null}
      {c.discretionary ? `${c.discretionary} discretionary` : null}
      {c.discretionary && notGraded ? ", " : null}
      {notGraded && notGradedHref ? (
        <Link href={notGradedHref as Route} className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {notGraded}
        </Link>
      ) : (
        notGraded
      )}
      {c.discretionary || notGraded ? "." : null}
      {`${noR} Rule figures use R as graded.`}
    </p>
  );
}

/** Cumulative net R by trade number (#1…#N, replay order), with its drawdown shaded: the shape behind "Deepest fall". */
function StatsCurve({ curve, small }: { curve: BtStatsView["curve"]; small: boolean }) {
  const gid = useId().replace(/:/g, "");
  if (curve.length < 2) return null;
  const data = [{ n: 0, cum: 0, dd: 0 }, ...curve.map((p) => ({ n: p.n, cum: p.cumR, dd: p.drawdownR }))];
  const y = rAxis(data.flatMap((d) => [d.cum, d.dd]));
  const last = curve.at(-1)!;
  const ticks = data.map((d) => d.n).filter((n) => n === 0 || n === data.length - 1 || (data.length > 12 ? n % 5 === 0 : n % 2 === 1));
  // Still: only the hunt line moves, once, by CSS (`hunt-draw`, design refresh Phase 4).
  const anim = { isAnimationActive: false };
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <figcaption className="type-label text-muted-foreground">Cumulative net R by trade number · drawdown shaded</figcaption>
      <div className={cn("hunt-draw h-[180px]", small && "opacity-70")} role="img" aria-label={`Cumulative net R by trade number: ends at ${formatR(last.cumR)} after ${trades(curve.length)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ ...chartTheme.margin, right: 16 }} accessibilityLayer={false} tabIndex={-1}>
            <defs>
              <linearGradient id={`${gid}-cum`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colors.cumulative} stopOpacity={chartTheme.area.topOpacity} />
                <stop offset="100%" stopColor={colors.cumulative} stopOpacity={chartTheme.area.bottomOpacity} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={colors.grid} />
            <XAxis dataKey="n" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} ticks={ticks} interval={0} tickFormatter={(n: number) => (n === 0 ? "Start" : `#${n}`)} />
            <YAxis width={56} interval={0} tickLine={false} axisLine={false} tick={tick} domain={y.domain} ticks={y.ticks} tickFormatter={(v: number) => R.tick(v, stepOf(y.ticks))} />
            <ReferenceLine y={0} stroke={colors.cursor} strokeDasharray="2 4" />
            <Tooltip
              cursor={{ stroke: colors.cursor }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
                    <p className="type-micro text-muted-foreground">{p.n === 0 ? "Start" : `Trade #${p.n}`}</p>
                    <p className="type-label tabular-nums">Net: {formatR(p.cum)}</p>
                    {p.dd < 0 ? <p className="type-label tabular-nums text-muted-foreground">Below peak: {formatR(p.dd)}</p> : null}
                  </div>
                );
              }}
            />
            <Area type="stepAfter" dataKey="dd" baseValue={0} stroke="none" fill={colors.loss} fillOpacity={0.18} dot={false} {...anim} />
            <Area type="linear" dataKey="cum" className="hunt-line" baseValue={0} stroke={colors.cumulative} strokeWidth={chartTheme.huntLine.strokeWidth} fill={`url(#${gid}-cum)`} dot={huntLineEnd(colors.cumulative, colors.surface)} {...anim} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

/**
 * Where the edge lives (V1.2 P1): each instrument against each session, net R after costs with the trade
 * count under it. A cell under 10 trades is greyed (§4); a cell with no trades reads "—", never 0R.
 */
function InstrumentSessionGrid({ grid }: { grid: BtGrid }) {
  const cells = Object.values(grid.cells).flatMap((r) => Object.values(r));
  const greyed = cells.some((c) => c.trades > 0 && isSmallSample(c.trades));
  return (
    <section aria-labelledby="bt-grid" className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="bt-grid" className="type-card-title">
            Instruments by session
          </h2>
          {greyed ? <LowSamplePill text="Cells with fewer than 10 trades are greyed." /> : null}
        </div>
        <p className="type-label text-muted-foreground">Net R after costs, and the trades it counts.</p>
      </div>
      <Table scrollLabel="Instruments by session, table" className="w-auto text-[13px]">
          <TableHeader>
            <TableRow>
              <TableHead className="type-micro min-w-36 text-muted-foreground">Instrument</TableHead>
              {grid.columns.map((c) => (
                <TableHead key={c} className="type-micro w-40 pr-3 text-right text-muted-foreground">
                  {tagLabel(c)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {grid.rows.map((row) => (
              <TableRow key={row} className="h-12">
                <TableHead scope="row" className="font-normal text-foreground">
                  {row}
                </TableHead>
                {grid.columns.map((col) => {
                  const cell = grid.cells[row]?.[col];
                  const small = !!cell && isSmallSample(cell.trades);
                  return (
                    <TableCell key={col} className="pr-3 text-right tabular-nums">
                      {!cell ? (
                        <span className="text-muted-foreground">
                          —<span className="sr-only">no trades</span>
                        </span>
                      ) : (
                        <span className="flex flex-col items-end">
                          {cell.withR ? <SignedRText value={cell.netR} bySign muted={small} /> : <span className="text-muted-foreground">no R</span>}
                          <span className="type-label tabular-nums text-muted-foreground">
                            {cell.withR < cell.trades ? `${cell.withR} of ${cell.trades} with R` : `${cell.trades} ${cell.trades === 1 ? "trade" : "trades"}`}
                            {small ? <span className="sr-only"> (low sample)</span> : null}
                          </span>
                        </span>
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
      </Table>
    </section>
  );
}

/** The dimensions the edge summary names, in the page's order. */
const EDGE_IDS = ["symbol", "session", "setups", "side", "exit"] as const;

/**
 * "Where your edge is" (V1.2 P1, ux-review): per dimension, the best and the weakest bucket by net R
 * after costs with its trade count, each linking to its card. Only buckets with R, never a "none"
 * bucket, and only where there are two to compare; greyed under 10 trades (§4).
 */
function EdgeSummary({ sections }: { sections: readonly BucketSection[] }) {
  const rows = EDGE_IDS.flatMap((id) => {
    const s = sections.find((x) => x.id === id);
    const known = (s?.buckets ?? []).filter((b) => b.trades > 0 && !b.none && b.net.r !== null);
    if (!s || known.length < 2) return [];
    const sorted = [...known].sort((a, b) => b.net.r! - a.net.r!);
    return [{ s, best: sorted[0]!, worst: sorted[sorted.length - 1]! }];
  });
  if (!rows.length) return null;
  const cell = (b: RepBucket) => (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <span className="text-foreground">{b.label}</span>
      <SignedRText value={b.net.r!} bySign muted={isSmallSample(b.trades)} />
      <span className="type-label tabular-nums text-muted-foreground">
        {b.trades} {b.trades === 1 ? "trade" : "trades"}
        {isSmallSample(b.trades) ? <span className="sr-only"> (low sample)</span> : null}
      </span>
    </span>
  );
  return (
    <section aria-labelledby="bt-edge" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="bt-edge" className="type-card-title">
        Where your edge is
      </h2>
      <Table className="text-[13px]">
        <TableHeader>
          <TableRow>
            <TableHead className="type-micro text-muted-foreground">By</TableHead>
            <TableHead className="type-micro text-muted-foreground">Best</TableHead>
            <TableHead className="type-micro text-muted-foreground">Weakest</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ s, best, worst }) => (
            <TableRow key={s.id} className="h-10">
              <TableHead scope="row" className="font-normal">
                <a href={`#${s.id}-title`} className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {s.title}
                </a>
              </TableHead>
              <TableCell>{cell(best)}</TableCell>
              <TableCell>{cell(worst)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

/**
 * How far the trades ran (audit P0-7): mean MFE and MAE in R of the stop, and how much of the best price
 * reached the winners kept. From the trades with MAE and MFE typed in the row (or on the trade page).
 */
function ExcursionCard({ x, of }: { x: BtExcursion; of: number }) {
  const small = isSmallSample(x.trades);
  return (
    <section aria-labelledby="bt-excursion" className="card-surface flex max-w-[1322px] flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="bt-excursion" className="type-card-title">
          Reached while open
        </h2>
        <span className="type-label text-muted-foreground">{`${x.trades} of ${trades(of)} with MAE and MFE`}</span>
        {small ? <LowSamplePill text={`${trades(x.trades)} with MAE and MFE: fewer than 10, so these figures are greyed.`} /> : null}
      </div>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3">
        <Fig label="Average MFE" tip="The best price reached while open, in R of the stop distance from entry.">
          <SignedRText value={x.mfeR} muted={small} />
        </Fig>
        <Fig label="Average MAE" tip="The worst price reached while open, in R of the stop distance from entry.">
          <SignedRText value={x.maeR} muted={small} />
        </Fig>
        <Fig label={`Winners kept (of ${x.winners})`} muted={small} tip="For each winner, its R after costs as a share of its MFE (a price distance, before costs), averaged. Low means exits leave much of the move.">
          {x.kept === null ? "— no winners" : `${Math.round(x.kept * 100)}% of the move`}
        </Fig>
      </dl>
    </section>
  );
}

/** The index after which the grid sits: the Sessions section, else Instruments, else the start. */
const gridAfter = (shown: readonly BucketSection[]) => {
  const session = shown.findIndex((s) => s.id === "session");
  return session >= 0 ? session : Math.max(0, shown.findIndex((s) => s.id === "symbol"));
};

/** A section whose trades all fall in one bucket (its first grain, for Time of day) says no more than the hero: it joins one "All trades" line. */
const single = (s: BucketSection) => (s.variants?.[0]?.buckets ?? s.buckets).filter((b) => b.trades > 0).length === 1;
const onlyBucket = (s: BucketSection) => (s.variants?.[0]?.buckets ?? s.buckets).find((b) => b.trades > 0)!;

/**
 * A backtest Stats tab (6C): the set's figures in R (the page's one hero is its net R) beside its curve,
 * where your edge is, the model's rules with their follow rate and cost, then Instruments, Sessions, the instrument ×
 * session grid, Setups, Long vs short, Exit, Execution windows and Day & Time (V1.2 P1),
 * through the Reports parts in R only (a backtest balance is notional), two up from 2200px (each card needs its table's width).
 */
export function BacktestStats({ view, notGradedHref }: { view: BtStatsView; notGradedHref?: string | null }) {
  const { counts, figures } = view;
  const small = isSmallSample(figures.trades);
  const hasR = figures.withR > 0;
  const singles = view.sections.filter(single);
  const shown = view.sections.filter((s) => !single(s));
  // A lone "No session" or "Not recorded" bucket says nothing: it stays out of the line.
  const allLine = singles.filter((s) => !onlyBucket(s).none).map((s) => `${s.column}: ${onlyBucket(s).label}`).join(" · ");
  const greyed = small || shown.some((s) => s.buckets.some((b) => b.trades > 0 && isSmallSample(b.trades)));
  return (
    <ROnly>
      <div className="flex flex-col gap-6">
        <section aria-labelledby="bt-stats-net" className="card-surface grid gap-6 p-5 min-[1440px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="bt-stats-net" className="type-label text-muted-foreground">
                  {`Net R after costs · ${trades(figures.trades)}`}
                </h2>
                {/* Why figures are greyed sits in the pill, not a sentence (V1.1 P0-5 leftovers, V1.2 P2-c). */}
                {greyed ? <LowSamplePill text={small ? `${trades(figures.trades)}: fewer than 10, so these figures are greyed.` : "Figures from fewer than 10 trades are greyed, here and in the sections below."} /> : null}
              </div>
              {figures.trades && hasR ? (
                <SignedRText value={figures.netR} bySign className="type-kpi-hero" muted={small} />
              ) : (
                <span className="type-kpi-hero text-muted-foreground">—{figures.trades ? <span className="type-label ml-2">no trades with R</span> : null}</span>
              )}
            </div>
            {figures.trades ? <FigureRow f={figures} /> : null}
            <AllLoggedLine all={view.all} counted={figures.trades} />
            <CountsNote c={counts} ruleSets={view.ruleSets} notGradedHref={notGradedHref} />
          </div>
          <StatsCurve curve={view.curve} small={small} />
        </section>

        {figures.trades ? <EdgeSummary sections={view.sections} /> : null}

        {figures.trades === 0 && counts.ruleFollowing === 0 ? (
          <section className="card-surface flex flex-col items-start gap-3 p-5">
            <h2 className="type-card-title">No graded trades yet</h2>
            <p className="type-label text-muted-foreground">Stats count the trades graded on the model&rsquo;s rules. Grade a trade and its figures show here.</p>
            {notGradedHref ? (
              <Link href={notGradedHref as Route} className="type-label rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Grade the next trade
              </Link>
            ) : null}
          </section>
        ) : (
          <>
            {view.models.map((m) => (
              // The card ends where its table does (1280px), not across an ultrawide page.
              <div key={m.id} className="max-w-[1322px]">
                <ModelRules m={m} />
              </div>
            ))}
            {view.excursion ? <ExcursionCard x={view.excursion} of={figures.trades} /> : null}
            {allLine ? (
              <p className="type-label card-surface px-5 py-3 text-muted-foreground">
                <span className="font-medium text-foreground">All trades in one bucket:</span> {allLine}
              </p>
            ) : null}
            {/* One R range for every bucket chart on the tab, so bars compare across sections (V1.2 P2-c). */}
            <SharedBucketRange sections={shown}>
            <div className="grid items-start gap-6 3xl:grid-cols-2 [&>*]:min-w-0">
              {shown.flatMap((s, i) => {
                const card = <BucketReport key={s.id} sections={[s]} headline={null} compact />;
                // The grid follows the two sections it crosses (or the first shown after them).
                const gridHere = view.grid && i === Math.min(gridAfter(shown), shown.length - 1);
                return gridHere ? [card, <InstrumentSessionGrid key="grid" grid={view.grid!} />] : [card];
              })}
              {view.grid && !shown.length ? <InstrumentSessionGrid grid={view.grid} /> : null}
            </div>
            </SharedBucketRange>
          </>
        )}
      </div>
    </ROnly>
  );
}

/**
 * A session's rule sets (Q194, Ikram, 4 Dec 2026): pooled by default; with more than one, "All rule
 * sets" and each set as links above the Stats, and a stale link says what is shown instead.
 */
export function SessionRuleSets({ pick }: { pick: CohortPick }) {
  if (pick.sets < 2 && !pick.missing) return null;
  return (
    <div className="flex flex-col gap-2">
      {pick.missing ? <p role="status" className="type-label text-warn">{`That rule set isn't in this session; showing ${pick.title.toLowerCase() === "all rule sets" ? "all rule sets, pooled" : pick.title}.`}</p> : null}
      {pick.sets > 1 ? (
        <>
          <span className="type-label text-muted-foreground">Rule set</span>
          <CohortPicker options={pick.options} focusOnArrival={false} />
          <p className="type-label text-muted-foreground">{pick.cohort ? pick.description : `${pick.description}: the model changed during the session. Pick a set to see it alone.`}</p>
        </>
      ) : null}
    </div>
  );
}

/** A rule set's Stats page body (6C): the picker names the set (a heading only when there is one set), its dates, then the Stats. */
export function CohortStatsBody({ pick, view }: { pick: CohortPick; view: BtStatsView | null }) {
  if (!pick.cohort || !view)
    return (
      <section className="card-surface flex flex-col items-start gap-3 p-5">
        <h2 className="type-card-title">No rule sets yet</h2>
        <p className="type-label text-muted-foreground">A rule set is the trades graded on the same rules. Grade a session&rsquo;s trades and its rule set shows here.</p>
      </section>
    );
  const many = pick.options.length > 1;
  const missing = pick.missing ? <p role="status" className="type-label text-warn">{`That rule set isn't in your backtest; showing ${pick.title}.`}</p> : null;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        {missing}
        {many ? <CohortPicker options={pick.options} /> : <h2 className="type-section-title">{pick.title}</h2>}
        <p className="type-label text-muted-foreground">
          {pick.description}
          <span className="sr-only">{many ? ` · ${pick.title}` : ""}</span>. Rewording a rule keeps its set; adding, archiving or moving a scored rule starts a new one.
        </p>
      </div>
      <BacktestStats view={view} />
    </div>
  );
}
