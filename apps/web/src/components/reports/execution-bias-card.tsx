"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { ExecutionStarsDisplay } from "@/components/grade-mark";
import { SignedRText, pct } from "@/components/reports/stat-parts";
import { isSmallSample } from "@/components/sample-size";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface OutcomeStarBucket {
  readonly label: string;
  readonly trades: number;
  /** Average execution rating (1–5), null when no rated trades. */
  readonly avgStars: number | null;
}

export interface StarBreakdownRow {
  readonly key: string;
  readonly stars: number | null;
  readonly label: string;
  readonly trades: number;
  readonly tradesWithR: number;
  readonly winRatePct: number | null;
  readonly netR: number | null;
  readonly expectancyR: number | null;
  readonly withinRulesPct: number | null;
}

export interface ExecutionBiasView {
  readonly winners: OutcomeStarBucket;
  readonly breakevens: OutcomeStarBucket;
  readonly losers: OutcomeStarBucket;
  readonly rows: readonly StarBreakdownRow[];
}

const BIAS_THRESHOLD = 0.5;
const MIN_BIAS_SAMPLE = 10;

/**
 * Execution ratings vs results (12 Dec 2026): checks whether subjective 1–5 execution ratings
 * track trade P&L instead of execution quality, and breaks down 1★–5★ + Not rated beside % within
 * rules. Never AI-generated; purely deterministic.
 */
export function ExecutionBiasCard({ view, sample = false }: { view: ExecutionBiasView; sample?: boolean }) {
  const { winners, breakevens, losers, rows } = view;
  const enoughSample = winners.trades >= MIN_BIAS_SAMPLE && losers.trades >= MIN_BIAS_SAMPLE && winners.avgStars !== null && losers.avgStars !== null;
  const gap = winners.avgStars !== null && losers.avgStars !== null ? winners.avgStars - losers.avgStars : null;
  const biased = enoughSample && gap !== null && gap >= BIAS_THRESHOLD;

  const fmtStar = (v: number | null) => (v === null ? "—" : `${v.toFixed(1)}★`);

  return (
    <section aria-labelledby="execution-bias-title" className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id="execution-bias-title" className="type-card-title">
            Execution ratings vs results
          </h2>
          <p className="type-label text-muted-foreground">
            Checks whether your 1–5 execution ratings follow the P&amp;L instead of how you executed.
          </p>
        </div>
        {sample ? (
          <span className="type-micro rounded-[6px] border border-(--control-border) px-2 py-0.5 text-muted-foreground">
            Sample
          </span>
        ) : null}
      </div>

      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[winners, breakevens, losers].map((b) => {
          const small = isSmallSample(b.trades);
          return (
            <div key={b.label} className="flex flex-col gap-1 rounded-md bg-raised px-3.5 py-3">
              <dt className="type-label text-muted-foreground">{b.label}</dt>
              <dd className="flex items-baseline gap-2 tabular-nums">
                <span className={cn("type-figure", small || b.avgStars === null ? "text-muted-foreground" : "text-foreground")}>
                  {fmtStar(b.avgStars)}
                </span>
                <span className="type-micro text-muted-foreground">
                  n = {b.trades}
                  {small && b.trades > 0 ? " · low sample" : ""}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>

      {biased ? (
        <p role="status" className="type-label chip-warn flex items-start gap-2 rounded-md px-3 py-2.5">
          <AlertTriangle aria-hidden strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-ochre" />
          <span>
            Your execution ratings average <strong className="font-semibold">+{gap.toFixed(1)} stars higher on winners than losers</strong> ({fmtStar(winners.avgStars)} vs {fmtStar(losers.avgStars)}). Your ratings may be following the result instead of your execution.
          </span>
        </p>
      ) : enoughSample ? (
        <p role="status" className="type-label flex items-start gap-2 rounded-md bg-raised px-3 py-2.5 text-muted-foreground">
          <CheckCircle2 aria-hidden strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-foreground" />
          <span>
            Winners and losers average similar execution ratings ({fmtStar(winners.avgStars)} vs {fmtStar(losers.avgStars)}) — no clear sign of outcome bias.
          </span>
        </p>
      ) : (
        <p className="type-label text-muted-foreground">
          Fewer than 10 rated winners or losers — too few trades to judge outcome bias yet.
        </p>
      )}

      <Table className="text-[13px]" scrollLabel="Execution stars breakdown">
        <TableHeader>
          <TableRow>
            <TableHead className="type-micro text-muted-foreground">Rating</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Trades</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Win rate</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Net R</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Expectancy</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Passed model</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const muted = isSmallSample(row.trades);
            const resultsMuted = isSmallSample(row.tradesWithR);
            return (
              <TableRow key={row.key} className="h-10">
                <TableCell>
                  {row.stars !== null ? (
                    <span className="inline-flex items-center gap-2">
                      <ExecutionStarsDisplay stars={row.stars} size="sm" />
                      <span className="sr-only">{row.label}</span>
                    </span>
                  ) : (
                    <span className="type-label text-muted-foreground">{row.label}</span>
                  )}
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", muted && "text-muted-foreground")}>
                  {row.trades}
                  {row.tradesWithR !== row.trades && <span className="type-label block text-muted-foreground">{row.tradesWithR} with R</span>}
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", resultsMuted && "text-muted-foreground")}>{pct(row.winRatePct)}</TableCell>
                <TableCell className="text-right">
                  {row.netR === null ? <span className="text-muted-foreground">—</span> : <SignedRText value={row.netR} bySign muted={resultsMuted} />}
                </TableCell>
                <TableCell className="text-right">
                  {row.expectancyR === null ? <span className="text-muted-foreground">—</span> : <SignedRText value={row.expectancyR} bySign muted={resultsMuted} />}
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", muted && "text-muted-foreground")}>{pct(row.withinRulesPct)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}
