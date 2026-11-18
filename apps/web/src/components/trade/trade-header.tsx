"use client";

import { Check, ChevronLeft, ChevronRight, Play, Share2 } from "lucide-react";
import Link from "next/link";
import type { Route } from "next";
import { OwlGlyph } from "@/components/glyphs/glyphs";
import { Button } from "@/components/ui/button";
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
 * design-direction §2.4 header: previous / next, symbol and date, Mark as reviewed, Insights,
 * Replay and Share (V2). Mark as reviewed is the screen's one gold action while the trade is
 * unreviewed; a reviewed trade shows a quiet "Reviewed" state instead.
 */
export function TradeHeader({ trade }: { trade: TradePageData }) {
  const index = TRADE_PAGES.findIndex((t) => t.slug === trade.slug);
  const prev = TRADE_PAGES[index - 1];
  const next = TRADE_PAGES[index + 1];
  const reviewed = trade.grades !== null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <nav aria-label="Trade navigation" className="flex gap-1">
          {prev ? (
            <Button variant="secondary" size="icon-sm" aria-label={`Previous trade, ${prev.day}`} nativeButton={false} render={<Link href={href(prev.slug)} />}>
              <ChevronLeft aria-hidden strokeWidth={1.5} />
            </Button>
          ) : (
            <Button variant="secondary" size="icon-sm" aria-label="No previous trade" disabled>
              <ChevronLeft aria-hidden strokeWidth={1.5} />
            </Button>
          )}
          {next ? (
            <Button variant="secondary" size="icon-sm" aria-label={`Next trade, ${next.day}`} nativeButton={false} render={<Link href={href(next.slug)} />}>
              <ChevronRight aria-hidden strokeWidth={1.5} />
            </Button>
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
        <ViewModeSwitch />
        {reviewed ? (
          <span className="type-label inline-flex h-8 items-center gap-1.5 rounded-md bg-raised px-3">
            <Check aria-hidden strokeWidth={1.5} className="size-4 text-laurel" /> Reviewed
          </span>
        ) : (
          <Button>
            <Check aria-hidden strokeWidth={1.5} /> Mark as reviewed
          </Button>
        )}
        <Tooltip>
          <TooltipTrigger render={<Button variant="ghost" aria-label="Insights for this trade" />}>
            <OwlGlyph size={18} aria-hidden className="text-bronze" />
          </TooltipTrigger>
          <TooltipContent>Insights are computed in Phase 5</TooltipContent>
        </Tooltip>
        <Later label="Replay" Icon={Play} />
        <Later label="Share" Icon={Share2} />
      </div>
    </div>
  );
}
