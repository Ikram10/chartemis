"use client";

import { CandlestickChart, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { RunningPnlChart } from "@/components/charts/running-pnl-chart";
import { NoStopFlag, RuleBreakBadge } from "@/components/flags";
import { RichTextToolbar } from "@/components/rich-text-toolbar";
import { StarRating } from "@/components/star-rating";
import { TagChip } from "@/components/tag-chip";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { STARTING_BALANCE } from "@/lab/fixtures";
import type { TradePageData } from "@/lab/trade-page-data";
import { unitFor, useViewMode, valueIn, type ViewMode, MONEY_HIDDEN } from "@/lib/view-mode";
import { cn } from "@/lib/utils";
import { UploadZone } from "./other-tabs";
import { formatPrice } from "./trade-format";

export type PaneId = "chart" | "notes" | "running-pnl";

const PIP = 0.0001;
const pipsBetween = (a: number, b: number) => (Math.abs(a - b) / PIP).toFixed(1);
const Mono = ({ children }: { children: ReactNode }) => <span className="font-mono text-[13px] tabular-nums">{children}</span>;

function Ochre({ children }: { children: ReactNode }) {
  return (
    <p className="type-label inline-flex items-start gap-1.5 text-ochre">
      <TriangleAlert aria-hidden strokeWidth={1.5} className="mt-0.5 size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/**
 * The review as structured data, rendered in the shape of Ikram's review note (design-direction
 * §2.4): Overview, Setup details, screenshot, Rating, Key takeaways. Stop and target are read
 * from the trade fields, never re-typed; a note level that differs is shown as a warning.
 */
function ReviewDocument({ trade }: { trade: TradePageData }) {
  const tagsIn = (category: string) => trade.tags.filter((t) => t.category === category);
  const context = trade.tags.filter((t) => t.category === "setups" && t.value !== trade.setup);
  const stopOk = trade.rResult.kind === "ok";
  return (
    <article aria-labelledby="review-title" className="flex flex-col gap-6">
      <h2 id="review-title" className="text-xl font-semibold">
        Trade review: {trade.pair}, {trade.session === "new york" ? "New York" : trade.session === "london" ? "London" : "no session"}, {trade.setup}
      </h2>

      <section aria-labelledby="review-overview" className="flex flex-col gap-2">
        <h3 id="review-overview" className="type-card-title">
          Overview
        </h3>
        <Table>
          <TableBody>
            <TableRow>
              <TableHead className="w-44">Setup</TableHead>
              <TableCell>
                <TagChip category="setups" value={trade.setup} /> <span className="text-muted-foreground">({trade.model})</span>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableHead>Direction</TableHead>
              <TableCell>{trade.direction}</TableCell>
            </TableRow>
            <TableRow>
              <TableHead>Market context</TableHead>
              <TableCell>
                <span className="flex flex-wrap gap-1">
                  {[...context, ...tagsIn("trend"), ...tagsIn("poi"), ...tagsIn("premiumDiscount")].map((t) => (
                    <TagChip key={`${t.category}-${t.value}`} category={t.category} value={t.value} />
                  ))}
                </span>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableHead>Execution window</TableHead>
              <TableCell>
                <TagChip category="executionWindow" value={trade.window} /> <span className="text-muted-foreground">from the {trade.openTime} open</span>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </section>

      <section aria-labelledby="review-setup" className="flex flex-col gap-2">
        <h3 id="review-setup" className="type-card-title">
          Setup details
        </h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Level</TableHead>
              <TableHead>Price</TableHead>
              <TableHead>Distance</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Entry</TableCell>
              <TableCell>
                <Mono>{formatPrice(trade.entry)}</Mono>
              </TableCell>
              <TableCell className="text-muted-foreground">–</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Stop loss</TableCell>
              <TableCell>
                {stopOk && trade.stopField !== null ? (
                  <Mono>{formatPrice(trade.stopField)}</Mono>
                ) : (
                  <NoStopFlag reason={trade.rResult.kind === "invalid-stop" ? trade.rResult.reason : "no-stop"} />
                )}
              </TableCell>
              <TableCell className="tabular-nums">{stopOk && trade.stopField !== null ? `${pipsBetween(trade.entry, trade.stopField)} pips` : "–"}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Take profit</TableCell>
              <TableCell>
                <Mono>{formatPrice(trade.targetField)}</Mono>
              </TableCell>
              <TableCell className="tabular-nums">{pipsBetween(trade.entry, trade.targetField)} pips</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        {trade.noteLevels ? (
          <div className="flex flex-col gap-1">
            <Ochre>
              Review note stop <Mono>{formatPrice(trade.noteLevels.stop)}</Mono> is not on the trade: the stop field equals entry.
            </Ochre>
            <Ochre>
              Review note target <Mono>{formatPrice(trade.noteLevels.target)}</Mono> differs from the trade target{" "}
              <Mono>{formatPrice(trade.targetField)}</Mono>. The trade field is used.
            </Ochre>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="review-shot" className="flex flex-col gap-2">
        <h3 id="review-shot" className="type-card-title">
          Screenshot
        </h3>
        <UploadZone />
      </section>

      <section aria-labelledby="review-rating" className="flex flex-col gap-2">
        <h3 id="review-rating" className="type-card-title">
          Rating
        </h3>
        <StarRating grades={trade.grades} variant="detailed" automaticFail={trade.autoFail !== null} />
        {trade.ruleBreak ? <RuleBreakBadge className="self-start" /> : null}
      </section>

      <section aria-labelledby="review-takeaways" className="flex flex-col gap-2">
        <h3 id="review-takeaways" className="type-card-title">
          Key takeaways
        </h3>
        <p className="type-body text-muted-foreground">No takeaways written for this sample trade.</p>
      </section>
    </article>
  );
}

function NotesEditor({ trade }: { trade: TradePageData }) {
  return (
    <div className="flex flex-col gap-4">
      <RichTextToolbar />
      {trade.grades ? (
        <ReviewDocument trade={trade} />
      ) : (
        <div className="min-h-48 rounded-md bg-surface px-4 py-3">
          <p className="type-body text-muted-foreground">Execute with conviction. Journal with clarity.</p>
        </div>
      )}
    </div>
  );
}

/** Trade note / Daily journal tabs, under the chart and the editor (design-direction §2.4). */
function NoteTabs({ trade }: { trade: TradePageData }) {
  return (
    <Tabs defaultValue="trade-note" className="gap-3">
      <TabsList variant="default">
        <TabsTrigger value="trade-note">Trade note</TabsTrigger>
        <TabsTrigger value="daily-journal">Daily journal</TabsTrigger>
      </TabsList>
      <TabsContent value="trade-note">
        <p className="type-body text-muted-foreground">
          {trade.grades ? null : "No trade note yet."}
        </p>
        {trade.grades ? <StarRating grades={trade.grades} automaticFail={trade.autoFail !== null} /> : null}
      </TabsContent>
      <TabsContent value="daily-journal">
        <p className="type-body text-muted-foreground">The {trade.dateLabel} journal opens here.</p>
      </TabsContent>
    </Tabs>
  );
}

function RunningPnl({ trade, mode }: { trade: TradePageData; mode: ViewMode }) {
  const risk = trade.rResult.kind === "ok" ? trade.rResult.risk : null;
  // R needs a stop; without one the curve is shown in dollars and says so.
  const shown: ViewMode = (mode === "r" || mode === "privacy") && risk === null ? "currency" : mode === "percent" && trade.outsideMonth ? "currency" : mode;
  // Without a stop the curve falls back to $, which privacy hides.
  const unit = mode === "privacy" && shown === "currency" ? MONEY_HIDDEN : unitFor(shown);
  const points = trade.running.map((p) => ({
    time: p.time,
    label: p.label,
    value: valueIn({ r: risk ? p.usd / risk : p.usd, usd: p.usd, pips: p.pips }, shown, { startingBalance: STARTING_BALANCE }),
  }));
  return (
    <section aria-labelledby="running-pnl-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="running-pnl-title" className="type-card-title">
          Running P&L <span className="type-label text-muted-foreground">({unit.netName === "gross pips" ? "gross pips" : unit.name})</span>
        </h2>
        <p className="type-label text-muted-foreground">
          Entry {unit.full(points[0]!.value)} · close {unit.full(points.at(-1)!.value)}
        </p>
      </div>
      {shown !== mode ? <p className="type-label text-muted-foreground">Shown in $: {mode === "r" ? "no R without a stop" : "no starting balance for this trade"}.</p> : null}
      <RunningPnlChart points={points} unit={unit} className="h-[360px]" />
      <p className="type-label text-muted-foreground">
        Only the fill points are known. The minute-by-minute path needs price data; the dashed line joins the fills.
      </p>
    </section>
  );
}

/** Right pane, three tabs: Chart · Notes · Running P&L (design-direction §2.4). */
export function TradePane({ trade, defaultPane = "chart", className }: { trade: TradePageData; defaultPane?: PaneId; className?: string }) {
  const mode = useViewMode((s) => s.mode);
  return (
    <Tabs defaultValue={defaultPane} className={cn("card-surface gap-4 p-5", className)}>
      <TabsList>
        <TabsTrigger value="chart">Chart</TabsTrigger>
        <TabsTrigger value="notes">Notes</TabsTrigger>
        <TabsTrigger value="running-pnl">Running P&L</TabsTrigger>
      </TabsList>
      <TabsContent value="chart" className="flex flex-col gap-5">
        <div className="flex min-h-[360px] flex-col items-center justify-center gap-2 rounded-lg bg-surface px-6 py-14 text-center">
          <CandlestickChart aria-hidden strokeWidth={1.5} className="size-8 text-muted-foreground" />
          <p className="type-card-title">Trade chart needs price data</p>
          <p className="type-body max-w-md text-muted-foreground">
            Candles with entry and exit markers need an M1 price source. Until then, add the trade&rsquo;s screenshots.
          </p>
        </div>
        <UploadZone />
        <NoteTabs trade={trade} />
      </TabsContent>
      <TabsContent value="notes">
        <NotesEditor trade={trade} />
      </TabsContent>
      <TabsContent value="running-pnl">
        <RunningPnl trade={trade} mode={mode} />
      </TabsContent>
    </Tabs>
  );
}
