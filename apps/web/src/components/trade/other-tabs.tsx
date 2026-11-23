"use client";

import { AUTOMATIC_FAILS } from "@chartemis/core";
import { Crosshair, ImageUp } from "lucide-react";
import { AutoFailFlag, RuleBreakBadge } from "@/components/flags";
import { StarRating } from "@/components/star-rating";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { TradePageData } from "@/lab/trade-page-data";
import { useLots } from "@/lib/view-mode";
import { formatPrice, useMoney } from "./trade-format";

/**
 * Strategy tab. Chartemis replaces TradeZella's rule checklist with the model's five-star rubric
 * and the automatic-fail flags (design-direction §2.4, §4). The Core Playbook rule checklist is
 * seeded with Strategies in Phase 3, so it is not shown here. The label names the rubric version
 * the review was graded on (reviews keep their version).
 */
export function StrategyTab({ trade }: { trade: TradePageData }) {
  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="trade-rubric" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-1">
          <p className="type-label text-muted-foreground">Core Playbook · {trade.model} · rubric v3.4</p>
          <h2 id="trade-rubric" className="type-card-title">
            Rubric
          </h2>
        </div>
        {trade.grades ? (
          <StarRating grades={trade.grades} variant="detailed" automaticFail={trade.autoFail !== null} />
        ) : (
          <div className="flex flex-col items-start gap-3">
            <StarRating grades={null} />
            <p className="type-body text-muted-foreground">Grade each star against the {trade.model} rubric, with a reason for every fail.</p>
            <Button variant="outline">Start review</Button>
          </div>
        )}
        {trade.ruleBreak ? <RuleBreakBadge className="self-start" /> : null}
      </section>

      <section aria-labelledby="trade-autofails" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="trade-autofails" className="type-card-title">
          Automatic fails
        </h2>
        <ul className="flex flex-col">
          {AUTOMATIC_FAILS.map((fail) => {
            const hit = trade.autoFail === fail.id;
            // A dual sweep makes Traditional SMC the only valid model (playbook), so the check does not apply to it.
            const applies = !(fail.id === "dual-sweep" && trade.model === "Traditional SMC");
            return (
              <li key={fail.id} className="flex min-h-10 items-center justify-between gap-3 border-t border-border py-2">
                <span className={cn("type-body", !hit && "text-muted-foreground")}>{fail.label}</span>
                {hit ? (
                  <AutoFailFlag id={fail.id} />
                ) : (
                  <span className="type-label text-muted-foreground">{!applies ? "Not applicable" : trade.grades ? "Clear" : "Not checked"}</span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <p className="type-label px-1 text-muted-foreground">The rule checklist comes with the strategy builder.</p>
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

export function AttachmentsTab() {
  return (
    <section aria-labelledby="trade-attachments" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="trade-attachments" className="type-card-title">
        Attachments
      </h2>
      <UploadZone />
    </section>
  );
}
