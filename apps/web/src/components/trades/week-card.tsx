"use client";

import { ChevronRight } from "lucide-react";
import { useId, useState } from "react";
import { DailyRBars } from "@/components/charts/series-charts";
import { ScoreBar } from "@/components/charts/score-radar";
import { resultOf } from "@/components/result-badge";
import { cn } from "@/lib/utils";
import { unitFor, useViewMode } from "@/lib/view-mode";
import { FIXTURE_TODAY } from "@/lab/system-data";
import { inMode, type TradingWeek } from "@/lab/trades-data";
import { TradeTable } from "./trade-table";
import { NetFigure, StatsGrid, toneOf } from "./trades-parts";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const TILE = {
  win: "bg-[color-mix(in_srgb,var(--color-laurel)_var(--tint-strength),transparent)]",
  loss: "bg-[color-mix(in_srgb,var(--color-terracotta)_var(--tint-strength),transparent)]",
  breakeven: "bg-raised outline-1 -outline-offset-1 outline-dashed outline-muted-foreground",
} as const;

/**
 * A week card (design-direction §2.3, TradeZella's Week view): Monday to Friday tiles and bars,
 * the week's stats and its Discipline score (Ikram, 18 Nov, in place of TradeZella's undocumented
 * scale). Expanded, the week's trades.
 */
export function WeekCard({ week, defaultOpen = false }: { week: TradingWeek; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode);
  const bars = week.days.map((d) => ({ day: d.short, r: d.r ?? 0, trades: d.trades, value: d.net ? inMode(d.net, mode) : 0 }));
  const score = week.discipline.score === null ? null : Math.round(week.discipline.score);

  return (
    <article aria-labelledby={`${id}-title`} className="card-surface flex flex-col gap-5 p-5">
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
            {week.label}
          </button>
        </h2>
        <p className="type-label text-muted-foreground">
          Net <NetFigure stats={week.stats} className="text-base font-semibold" />
        </p>
      </header>

      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label={`${week.label}, Monday to Friday`}>
        {week.days.map((d) => (
          <li
            key={d.dayOfMonth}
            className={cn(
              "flex min-h-20 flex-col items-end justify-between rounded-md p-2.5 text-right",
              d.r === null ? "ring-1 ring-inset ring-border" : TILE[resultOf(d.r)],
            )}
          >
            <span className="type-label text-muted-foreground">{d.label}</span>
            {d.net && d.r !== null ? (
              <>
                <span className={cn("text-sm font-semibold tabular-nums", unit.masked ? undefined : toneOf(d.r))}>{unit.full(inMode(d.net, mode))}</span>
                <span className="type-micro text-muted-foreground">{plural(d.trades, "trade")}</span>
              </>
            ) : d.dayOfMonth > FIXTURE_TODAY ? null : (
              <span className="type-micro text-muted-foreground">No trades</span>
            )}
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)]">
        <DailyRBars data={bars} unit={unit} className="h-[184px]" allTicks />
        <div className="flex flex-col gap-5">
          <StatsGrid stats={week.stats} />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-4">
            <p className="type-label text-muted-foreground">Discipline score</p>
            {score === null ? (
              <p className="type-label text-muted-foreground">No reviewed trades</p>
            ) : (
              <>
                <p className="text-sm font-semibold tabular-nums">
                  {score}
                  <span className="type-label ml-1.5 font-normal text-muted-foreground">of {plural(week.discipline.reviewed, "reviewed trade")}</span>
                </p>
                <ScoreBar value={score} label={`Discipline score, ${week.label}`} ticks={false} className="max-w-72 flex-1" />
              </>
            )}
          </div>
        </div>
      </div>

      <div id={`${id}-trades`} hidden={!open}>
        <TradeTable
          compact
          rows={week.rows}
          columns={["date", "pair", "side", "setup", "net", "r", "stars", "reviewed"]}
          caption={`${week.label}: ${plural(week.rows.length, "trade")}`}
        />
      </div>
    </article>
  );
}
