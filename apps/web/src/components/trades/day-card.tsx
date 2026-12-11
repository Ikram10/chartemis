"use client";

import { ChevronRight, NotebookPen, Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useId, useState } from "react";
import type { Insight } from "@chartemis/core";
import { RunningPnlChart } from "@/components/charts/running-pnl-chart";
import { DayInsightsButton } from "@/components/insights/insight-list";
import { StarRating } from "@/components/star-rating";
import { Button } from "@/components/ui/button";
import { pairLabel, rangeLabel, sideLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { unitFor, useViewMode } from "@/lib/view-mode";
import { inMode, type TradingDay } from "@/lab/trades-data";
import { TradeTable } from "./trade-table";
import { NetFigure, StatsGrid } from "./trades-parts";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * A day card (design-direction §2.3, TradeZella's Day view): date and net over the day's running
 * result and its stats; expanded, the day's trades. The owl opens the day's insights (5E); a mood
 * icon joins the header once the fixtures carry mood.
 */
export function DayCard({ day, defaultOpen = false, insights = [] }: { day: TradingDay; defaultOpen?: boolean; insights?: readonly Insight[] }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode);
  const curve = day.curve.map((p) => ({ time: p.time, label: p.label, value: inMode(p, mode) }));

  return (
    <article id={`day-${day.dayOfMonth}`} aria-labelledby={`${id}-title`} className="card-surface flex scroll-mt-4 flex-col gap-4 p-5">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id={`${id}-title`} className="contents">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-trades`}
            onClick={() => setOpen((o) => !o)}
            className="inline-flex items-center gap-2 rounded-sm text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronRight
              aria-hidden
              strokeWidth={1.5}
              className={cn("size-4 transition-transform duration-(--duration-ui)", open && "rotate-90")}
            />
            {day.dateLabel}
          </button>
        </h2>
        <p className="type-label text-muted-foreground">
          Net <NetFigure stats={day.stats} className="text-base font-semibold" />
        </p>
        <div className="ml-auto flex items-center gap-2">
          <DayInsightsButton insights={insights} dayLabel={day.dateLabel} />
          {day.journaled ? (
            <span className="type-label inline-flex items-center gap-1.5 text-muted-foreground">
              <NotebookPen aria-hidden strokeWidth={1.5} className="size-4" /> Journaled
            </span>
          ) : null}
          <Button variant="secondary" size="sm">
            <Plus aria-hidden strokeWidth={1.5} /> Add note
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)] lg:items-center">
        {day.rows.length === 1 ? (
          (() => {
            const row = day.rows[0]!;
            const page = row.page;
            const mistakes = page.tags.filter((t) => t.category === "Mistakes");
            return (
              <div aria-label="Execution summary" className="flex flex-col justify-center gap-2.5 rounded-lg bg-raised/60 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <StarRating grades={page.grades} passMark={page.passMark} automaticFail={Boolean(page.autoFail)} />
                  <Link
                    href={`/lab/trade/${page.slug}` as Route}
                    className="type-body font-medium underline decoration-border underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {pairLabel(page.pair)}
                  </Link>
                  <span className="type-label rounded-sm bg-surface px-2 py-0.5 text-muted-foreground">{sideLabel(page.direction)}</span>
                  <span className="type-label ml-auto tabular-nums text-muted-foreground">{page.openTime.slice(0, 5)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="type-label rounded-sm bg-surface px-2 py-0.5 text-foreground">{page.model}</span>
                  {page.setup ? <span className="type-label rounded-sm bg-surface px-2 py-0.5 text-muted-foreground">{page.setup}</span> : null}
                  {page.window ? <span className="type-label rounded-sm bg-surface px-2 py-0.5 tabular-nums text-muted-foreground">{rangeLabel(page.window)}</span> : null}
                  {mistakes.map((m) => (
                    <span key={m.value} className="type-label rounded-sm bg-crimson/15 px-2 py-0.5 text-crimson">
                      {m.value}
                    </span>
                  ))}
                </div>
              </div>
            );
          })()
        ) : (
          <figure className="flex flex-col gap-1">
            <RunningPnlChart points={curve} unit={unit} className="h-[140px]" />
            <figcaption className="type-micro text-muted-foreground">From the fills · minute path needs price data</figcaption>
          </figure>
        )}
        <StatsGrid stats={day.stats} />
      </div>

      <div id={`${id}-trades`} hidden={!open}>
        <TradeTable
          compact
          rows={day.rows}
          columns={["time", "pair", "side", "setup", "net", "r", "stars", "reviewed"]}
          caption={`${day.dateLabel}: ${plural(day.rows.length, "trade")}`}
        />
      </div>
    </article>
  );
}
