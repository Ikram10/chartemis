"use client";

import { CandlestickChart } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import type { ReactNode } from "react";
import { RunningPnlChart } from "@/components/charts/running-pnl-chart";
import { LegacyLevelsFlag, NoStopFlag } from "@/components/flags";
import { resultOf } from "@/components/result-badge";
import { RichTextToolbar } from "@/components/rich-text-toolbar";
import { StarRating } from "@/components/star-rating";
import { FixtureTagChip as TagChip } from "@/lab/fixture-tag-chip";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { STARTING_BALANCE } from "@/lab/fixtures";
import { hasUnresolvedDataFlag, NOTES, reviewLevels, type LegacyIssue } from "@/lab/notebook-data";
import type { TradePageData } from "@/lab/trade-page-data";
import { MASK, unitFor, useViewMode, valueIn, type ViewMode, MONEY_HIDDEN } from "@/lib/view-mode";
import { formatR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { InfoTip } from "@/components/info-tip";
import { UploadZone } from "./other-tabs";
import { formatPrice } from "./trade-format";
import { labPips } from "@/lab/trading-settings";

export type PaneId = "chart" | "notes" | "running-pnl";

const pipsBetween = (a: number, b: number, pair: string) => Math.abs(labPips(a, b, pair)).toFixed(1);
const Mono = ({ children }: { children: ReactNode }) => <span className="font-mono text-[13px] tabular-nums">{children}</span>;

/**
 * The review as structured data, rendered in the shape of Ikram's review note (design-direction
 * §2.4): Overview, Setup details, screenshot, Rating, Key takeaways. Stop and target are read
 * from the trade fields, never re-typed; a note level that differs is shown as a warning.
 */
const LEGACY_REASONS: Record<LegacyIssue, string> = {
  "note-stop-not-on-trade": "The note's stop is not the trade's stop field.",
  "note-target-differs": "The note's target differs from the trade's target field.",
};

export function ReviewDocument({ trade }: { trade: TradePageData }) {
  const tagsIn = (category: string) => trade.tags.filter((t) => t.category === category);
  const context = trade.tags.filter((t) => t.category === "setups" && t.value !== trade.setup);
  // Stop and target come from the trade fields only (design-direction §3).
  const levels = reviewLevels(trade);
  const mode = useViewMode((st) => st.mode);
  const privacy = mode === "privacy";
  const risk = trade.rResult.kind === "ok" ? trade.rResult.risk : null;
  const riskPct = risk !== null && trade.balanceBefore !== null ? (risk / trade.balanceBefore) * 100 : null;
  return (
    <article aria-labelledby="review-title" className="flex flex-col gap-6">
      <h2 id="review-title" className="type-section-title">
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
            {/* audit_rubric §2 lines the fixtures do not carry: shown as not recorded, never filled in. */}
            {["Variation", "DXY", "FRVP"].map((label) => (
              <TableRow key={label}>
                <TableHead>{label}</TableHead>
                <TableCell className="text-muted-foreground">Not recorded</TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableHead>Execution window</TableHead>
              <TableCell>
                <TagChip category="executionWindow" value={trade.window} /> <span className="text-muted-foreground">from the {trade.openTime} open</span>
              </TableCell>
            </TableRow>
            {/* audit_rubric §2: News and Mistakes lines. */}
            <TableRow>
              <TableHead>News</TableHead>
              <TableCell>
                <span className="flex flex-wrap gap-1">
                  {tagsIn("news").length ? tagsIn("news").map((t) => <TagChip key={t.value} category="news" value={t.value} />) : <span className="text-muted-foreground">Not recorded</span>}
                </span>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableHead>Mistakes</TableHead>
              <TableCell>
                <span className="flex flex-wrap gap-1">
                  {tagsIn("mistakes").length ? tagsIn("mistakes").map((t) => <TagChip key={t.value} category="mistakes" value={t.value} />) : <span className="text-muted-foreground">None</span>}
                </span>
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
                {levels.stop !== null ? (
                  <Mono>{formatPrice(levels.stop)}</Mono>
                ) : (
                  <NoStopFlag reason={trade.rResult.kind === "invalid-stop" ? trade.rResult.reason : "no-stop"} />
                )}
              </TableCell>
              <TableCell>{levels.stop !== null ? <Mono>{pipsBetween(levels.entry, levels.stop, trade.pair)} pips</Mono> : "–"}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Take profit</TableCell>
              <TableCell>
                <Mono>{formatPrice(levels.target)}</Mono>
              </TableCell>
              <TableCell>
                <Mono>{pipsBetween(levels.entry, levels.target, trade.pair)} pips</Mono>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-[13px]">
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Lots</dt>
            <dd>
              <Mono>{privacy ? MASK : trade.lots.toFixed(2)}</Mono>
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Risk</dt>
            <dd className="tabular-nums">{riskPct === null ? "–" : privacy ? MASK : `${riskPct.toFixed(2)}% of the balance before the trade`}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Result</dt>
            <dd>
              {trade.rResult.kind === "ok" ? (
                <span className={cn("font-medium tabular-nums", { win: "text-laurel", loss: "text-terracotta", breakeven: "" }[resultOf(trade.rResult.r)])}>
                  {formatR(trade.rResult.r)} net
                </span>
              ) : (
                <span className="text-muted-foreground">No R (no usable stop)</span>
              )}
            </dd>
          </div>
        </dl>
        {levels.legacy?.issues.length ? (
          <div className="flex flex-wrap items-center gap-2 rounded-md bg-raised px-3 py-2">
            <LegacyLevelsFlag reasons={levels.legacy.issues.map((i) => LEGACY_REASONS[i])} />
            <p className="type-label text-muted-foreground">
              Legacy review note, not used:{" "}
              {levels.legacy.issues.includes("note-stop-not-on-trade") ? (
                <>
                  its stop <Mono>{formatPrice(levels.legacy.stop)}</Mono> is not the trade&rsquo;s stop field.{" "}
                </>
              ) : null}
              {levels.legacy.issues.includes("note-target-differs") ? (
                <>
                  Its target <Mono>{formatPrice(levels.legacy.target)}</Mono> differs from the trade target <Mono>{formatPrice(levels.target)}</Mono>.{" "}
                </>
              ) : null}
              The trade fields are used.
            </p>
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
        <StarRating grades={trade.grades} passMark={trade.passMark} variant="detailed" automaticFail={trade.autoFail !== null} dataFlag={hasUnresolvedDataFlag(trade)} />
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

/** The day journal note for a trade's date, if the day is journaled. */
function journalFor(trade: TradePageData): Route | null {
  const [d, m] = trade.day.split(" ");
  if (m !== "Nov") return null;
  const note = NOTES.find((n) => n.folderId === "daily-journal" && n.date === `2026-11-${d!.padStart(2, "0")}`);
  return note ? (`/lab/notebook/day/${Number(d)}-nov` as Route) : null;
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
        {trade.grades ? <StarRating grades={trade.grades} passMark={trade.passMark} automaticFail={trade.autoFail !== null} dataFlag={hasUnresolvedDataFlag(trade)} /> : null}
      </TabsContent>
      <TabsContent value="daily-journal">
        {journalFor(trade) ? (
          <Link href={journalFor(trade)!} className="type-body rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Open the {trade.dateLabel} journal in the Notebook
          </Link>
        ) : (
          <p className="type-body text-muted-foreground">No journal for {trade.dateLabel} yet.</p>
        )}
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
        <div className="flex items-center gap-1.5">
          <h2 id="running-pnl-title" className="type-card-title">
            Running P&L <span className="type-label text-muted-foreground">({unit.netName === "gross pips" ? "gross pips" : unit.name})</span>
          </h2>
          <InfoTip label="About this chart" text="Only the fill points are known. The minute-by-minute path needs price data; the dashed line joins the fills." />
        </div>
        <p className="type-label text-muted-foreground">
          Entry {unit.full(points[0]!.value)} · close {unit.full(points.at(-1)!.value)}
        </p>
      </div>
      {shown !== mode ? <p className="type-label text-muted-foreground">Shown in $: {mode === "r" ? "no R without a stop" : "no starting balance for this trade"}.</p> : null}
      <RunningPnlChart points={points} unit={unit} className="h-[360px]" />
      <p className="type-label flex items-center gap-2 text-muted-foreground">
        <svg aria-hidden width="20" height="2" className="text-muted-foreground"><line x1="0" y1="1" x2="20" y2="1" stroke="currentColor" strokeWidth="2" strokeDasharray="4 3" /></svg>
        Straight line between fills (not the price path)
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
