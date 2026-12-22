"use client";

import { hasUnresolvedDataFlag } from "@/lab/notebook-data";
import Link from "@/components/ui/link";
import { Crosshair, ImageUp } from "lucide-react";
import { AutoFailFlag } from "@/components/flags";
import { StarRating } from "@/components/star-rating";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { slugOfModel, STRATEGY_VERSIONS } from "@/lab/models-data";
import { hardRules } from "@/lab/fixture-review";
import { labTradeScreenshots } from "@/lab/trade-attachments";
import type { TradePageData } from "@/lab/trade-page-data";
import { useLots } from "@/lib/view-mode";
import { formatPrice, useMoney } from "./trade-format";

/**
 * Strategy tab. Chartemis replaces TradeZella's rule checklist with the model's graded sections
 * and its hard rules (automatic fails) (design-direction §2.4, §4). The model is the strategy (Ikram,
 * 21 Nov 2026), and its rules are the rubric, so no separate checklist is shown. The label names
 * the version the review was graded on (reviews keep their version).
 */
export function StrategyTab({ trade }: { trade: TradePageData }) {
  const graded = STRATEGY_VERSIONS.find((v) => v.id === trade.versionId);
  const current = STRATEGY_VERSIONS.find((v) => v.strategyId === slugOfModel(trade.model))!;
  const versionLabel = graded
    ? `${trade.model} · graded on version ${graded.version} · rubric ${graded.rubricVersion}`
    : `${trade.model} · not reviewed · current version ${current.version} · rubric ${current.rubricVersion}`;
  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="trade-rubric" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-1">
          <p className="type-label text-muted-foreground">{versionLabel}</p>
          <h2 id="trade-rubric" className="type-card-title">
            Rubric
          </h2>
        </div>
        {trade.grades ? (
          <StarRating grades={trade.grades} passMark={trade.passMark} variant="detailed" automaticFail={trade.autoFail !== null} dataFlag={hasUnresolvedDataFlag(trade)} />
        ) : (
          <div className="flex flex-col items-start gap-3">
            <StarRating grades={null} passMark={trade.passMark} />
            <p className="type-body text-muted-foreground">Grade each section against the {trade.model} model&rsquo;s rules, with a reason for every fail.</p>
            <Button variant="outline">Start review</Button>
          </div>
        )}
      </section>

      <section aria-labelledby="trade-hard-rules" className="card-surface flex flex-col gap-3 p-5">
        <div className="flex flex-col gap-1">
          <h2 id="trade-hard-rules" className="type-card-title">
            Hard rules
          </h2>
          <p className="type-label text-muted-foreground">A missed hard rule is an automatic fail: a rule break whatever the score.</p>
        </div>
        <ul className="flex flex-col">
          {hardRules(trade.model).map((rule) => {
            const missed = trade.autoFail !== null && trade.autoFail === rule.mistake;
            return (
              <li key={rule.id} className="flex min-h-10 items-center justify-between gap-3 border-t border-border py-2">
                <span className={cn("type-body", !missed && "text-muted-foreground")}>{rule.text}</span>
                {missed ? (
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="type-label font-semibold text-foreground">Missed</span>
                    <AutoFailFlag />
                  </span>
                ) : (
                  <span className={cn("type-label shrink-0", trade.grades ? "text-laurel" : "text-muted-foreground")}>{trade.grades ? "Met" : "Not checked"}</span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <Link
        href={`/lab/models/${slugOfModel(trade.model)}/rules`}
        className="type-body self-start rounded-sm px-1 text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        View model
      </Link>
    </div>
  );
}

/** Executions tab: one row per fill. Commission is a round-turn amount, so it is shown once. */
export function ExecutionsTab({ trade }: { trade: TradePageData }) {
  const money = useMoney();
  const lots = useLots();
  return (
    <section aria-labelledby="trade-executions" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="trade-executions" className="type-card-title">
        Executions
      </h2>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Time (UK)</TableHead>
            <TableHead>Side</TableHead>
            <TableHead className="text-right">Price</TableHead>
            <TableHead className="text-right">Lots</TableHead>
            <TableHead className="text-right">Gross P&L</TableHead>
            <TableHead className="w-10">
              <span className="sr-only">Locate on chart</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {trade.executions.map((e, i) => (
            <TableRow key={i}>
              <TableCell className="tabular-nums">
                <span className="flex flex-col">
                  {e.time}
                  <span className="type-micro text-muted-foreground">{e.label}</span>
                </span>
              </TableCell>
              <TableCell>{e.side}</TableCell>
              <TableCell className="text-right font-mono tabular-nums">{formatPrice(e.price)}</TableCell>
              <TableCell className="text-right font-mono tabular-nums">{lots(e.lots)}</TableCell>
              <TableCell
                className={cn(
                  "text-right tabular-nums",
                  e.gross === null ? "text-muted-foreground" : e.gross > 0 ? "text-laurel" : e.gross < 0 ? "text-terracotta" : "",
                )}
              >
                {e.gross === null ? "Opening fill" : money(e.gross)}
              </TableCell>
              <TableCell>
                <Tooltip>
                  <TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-disabled aria-label={`Locate the ${e.time} fill on the chart`} />}>
                    <Crosshair aria-hidden strokeWidth={1.5} />
                  </TooltipTrigger>
                  <TooltipContent>The trade chart needs price data</TooltipContent>
                </Tooltip>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="type-label text-muted-foreground">
        Commission {money(trade.commission, { signed: false })} round turn ({money(trade.commission / trade.lots, { signed: false })} per lot) · swap{" "}
        {money(trade.swap, { signed: false })}
      </p>
    </section>
  );
}

/** An upload zone, look only: uploads come with Storage in Phase 4. */
export function UploadZone({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-2 rounded-lg border border-dashed border-input px-6 py-8 text-center", className)}>
      <ImageUp aria-hidden strokeWidth={1.5} className="size-6 text-muted-foreground" />
      <p className="type-body">Drop screenshots here</p>
      <p className="type-label text-muted-foreground">PNG or JPG, up to 10MB</p>
    </div>
  );
}

export function AttachmentsTab({ trade }: { trade?: TradePageData }) {
  const previews = trade ? labTradeScreenshots(trade.slug) : [];
  return (
    <section aria-labelledby="trade-attachments" className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="trade-attachments" className="type-card-title">
          Attachments
        </h2>
        {previews.length ? (
          <span className="type-label tabular-nums text-muted-foreground">
            {previews.length} {previews.length === 1 ? "screenshot" : "screenshots"}
          </span>
        ) : null}
      </div>
      {previews.length ? (
        <ul aria-label="Trade screenshots" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {previews.map((item) => (
            <li key={item.id} className="overflow-hidden rounded-lg border border-border bg-raised">
              <figure className="flex flex-col">
                {/* eslint-disable-next-line @next/next/no-img-element -- lab SVG data URI preview */}
                <img src={item.url} alt={`Sample screenshot: ${item.label}`} className="aspect-video w-full object-cover" />
                <figcaption className="type-label px-3 py-2 text-muted-foreground">{item.label}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
      ) : null}
      <UploadZone />
    </section>
  );
}
