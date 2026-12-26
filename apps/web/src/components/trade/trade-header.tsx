"use client";

import { Check, ChevronLeft, ChevronRight, Play, Share2 } from "lucide-react";
import Link from "@/components/ui/link";
import type { Route } from "next";
import type { Insight } from "@chartemis/core";
import { InsightsPopover } from "@/components/insights/insight-list";
import { PageToolbar } from "@/components/shell/page-toolbar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { TRADE_PAGES, type TradePageData } from "@/lab/trade-page-data";

const href = (slug: string) => `/lab/trade/${slug}` as Route;

function Later({ label, Icon }: { label: string; Icon: typeof Play }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant="ghost" aria-disabled className="text-muted-foreground" />}>
        <Icon aria-hidden strokeWidth={1.5} /> {label}
      </TooltipTrigger>
      <TooltipContent>{label} arrives in V2</TooltipContent>
    </Tooltip>
  );
}

/**
 * design-direction §2.4 header: previous / next, symbol and date, Grade, Insights, Replay and
 * Share (V2). A trade is reviewed once it is graded, so Grade is the screen's one primary action
 * while it is ungraded (V1.1 P0-3); a graded trade shows a quiet "Reviewed" state instead.
 */
export function TradeHeader({ trade, insights, insightsOpen = false }: { trade: TradePageData; insights: readonly Insight[]; insightsOpen?: boolean }) {
  const index = TRADE_PAGES.findIndex((t) => t.slug === trade.slug);
  const prev = TRADE_PAGES[index - 1];
  const next = TRADE_PAGES[index + 1];
  const reviewed = trade.grades !== null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <nav aria-label="Trade navigation" className="flex gap-1 max-sm:gap-4 sm:pointer-coarse:gap-5">
          {prev ? (
            <Link href={href(prev.slug)} className={buttonVariants({ variant: "secondary", size: "icon-sm" })} aria-label={`Previous trade, ${prev.day}`} aria-keyshortcuts="J" data-shortcut="older">
              <ChevronLeft aria-hidden strokeWidth={1.5} />
            </Link>
          ) : (
            <Button variant="secondary" size="icon-sm" aria-label="No previous trade" disabled>
              <ChevronLeft aria-hidden strokeWidth={1.5} />
            </Button>
          )}
          {next ? (
            <Link href={href(next.slug)} className={buttonVariants({ variant: "secondary", size: "icon-sm" })} aria-label={`Next trade, ${next.day}`} aria-keyshortcuts="K" data-shortcut="newer">
              <ChevronRight aria-hidden strokeWidth={1.5} />
            </Link>
          ) : (
            <Button variant="secondary" size="icon-sm" aria-label="No next trade" disabled>
              <ChevronRight aria-hidden strokeWidth={1.5} />
            </Button>
          )}
        </nav>
        <h1 className="type-section-title">{trade.pair.replace("/", "")}</h1>
        <p className="type-label text-muted-foreground">{trade.dateLabel}</p>
        {trade.outsideMonth ? <p className="type-label text-muted-foreground">· example trade, outside the fixture month</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PageToolbar><ViewModeSwitch /></PageToolbar>
        {reviewed ? (
          <span className="type-label inline-flex h-8 items-center gap-1.5 rounded-md bg-raised px-3">
            <Check aria-hidden strokeWidth={1.5} className="size-4 text-laurel" /> Reviewed
          </span>
        ) : (
          <Link href={`/lab/grade/${trade.slug}` as Route} className={buttonVariants()}>
            Grade<span className="sr-only"> this trade</span>
          </Link>
        )}
        <InsightsPopover insights={insights} defaultOpen={insightsOpen} />
        <Later label="Replay" Icon={Play} />
        <Later label="Share" Icon={Share2} />
      </div>
    </div>
  );
}
