"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { resultOf } from "@/components/result-badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatUsd, MASK, unitFor, useViewMode } from "@/lib/view-mode";
import { inMode, type PeriodStats, type TradingDay } from "@/lab/trades-data";

export type TradesView = "day" | "week" | "table";

const VIEWS: readonly { id: TradesView; label: string }[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "table", label: "Table" },
];

/** Day · Week · Table (design-direction §2.3). Each view is its own page, so these are links. */
export function ViewTabs({ view }: { view: TradesView }) {
  return (
    <nav aria-label="Trades view" className="inline-flex h-8 items-center gap-0.5 self-start rounded-md bg-raised p-0.5">
      {VIEWS.map((v) => (
        <Link
          key={v.id}
          href={`/lab/trades/${v.id}`}
          aria-current={v.id === view ? "page" : undefined}
          className={cn(
            "inline-flex h-7 items-center rounded-sm px-3 text-sm outline-none transition-colors duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-ring",
            v.id === view ? "segment-active" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}

const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;
export const toneOf = (r: number) => TONE[resultOf(r)];

/** The period's net in the view mode, coloured by net R (a sign is always shown). */
export function NetFigure({ stats, className }: { stats: Pick<PeriodStats, "net">; className?: string }) {
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode);
  return (
    <span className={cn("tabular-nums", unit.masked ? undefined : toneOf(stats.net.r), className)}>{unit.full(inMode(stats.net, mode))}</span>
  );
}

function Stat({ label, children, note }: { label: string; children: ReactNode; note?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold whitespace-nowrap tabular-nums">
        {children}
        {note ? <span className="type-label ml-1.5 font-normal text-muted-foreground">{note}</span> : null}
      </dd>
    </div>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The stats grid of a day or week card (TradeZella's Total trades, Gross P&L, Winners / Losers,
 * Commissions, Win rate, Volume, Profit factor). Gross follows the view mode; the profit factor
 * stays in R. Periods this small always sit under ~10 trades, so rates carry their count.
 */
export function StatsGrid({ stats }: { stats: PeriodStats }) {
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode);
  const gross = inMode(stats.gross, mode);
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
      <Stat label="Total trades">{stats.trades}</Stat>
      <Stat label={mode === "pips" ? "Gross pips" : "Gross P&L"}>
        <span className={unit.masked ? undefined : toneOf(stats.gross.r)}>{unit.full(gross)}</span>
      </Stat>
      <Stat label="Winners / losers" note={stats.breakevens ? `${stats.breakevens} BE` : undefined}>
        {stats.wins} / {stats.losses}
      </Stat>
      <Stat label="Commissions">{mode === "privacy" ? MASK : formatUsd(stats.costs, { signed: false })}</Stat>
      <Stat label="Win rate" note={`of ${stats.trades}`}>
        {Math.round(stats.winRatePct)}%
      </Stat>
      <Stat label="Volume">
        <span className="font-mono text-[13px]">{stats.volume.toFixed(2)}</span>
        <span className="type-label ml-1 font-normal text-muted-foreground">lots</span>
      </Stat>
      <Stat label="Profit factor" note={stats.profitFactor === null ? undefined : `of ${stats.trades}`}>
        {stats.profitFactor === null ? (
          <span className="text-muted-foreground">
            —<span className="sr-only">: no losing trade</span>
          </span>
        ) : (
          stats.profitFactor.toFixed(2)
        )}
      </Stat>
    </dl>
  );
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;

/**
 * Small month calendar beside the Day and Week views (TradeZella's, Monday-first). Traded days
 * are underlined in the result colour and jump to their day card; month arrows wait for real data.
 */
/** Traded days link to their card in the Day view. */
export function MiniCalendar({ days }: { days: readonly TradingDay[] }) {
  const traded = new Map(days.map((d) => [d.dayOfMonth, d]));
  const lead = (new Date(Date.UTC(2026, 10, 1)).getUTCDay() + 6) % 7;
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: 30 }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  return (
    <section aria-labelledby="mini-calendar" className="card-surface flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon-sm" aria-label="Previous month">
          <ChevronLeft aria-hidden strokeWidth={1.5} />
        </Button>
        <h2 id="mini-calendar" className="type-card-title">
          November 2026
        </h2>
        <Button variant="ghost" size="icon-sm" aria-label="Next month">
          <ChevronRight aria-hidden strokeWidth={1.5} />
        </Button>
      </div>
      <table className="w-full table-fixed text-center">
        <caption className="sr-only">November 2026, traded days link to their trades</caption>
        <thead>
          <tr>
            {WEEKDAYS.map((d) => (
              <th key={d} scope="col" className="type-micro pb-1 font-medium text-muted-foreground">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, i) => (
            <tr key={i}>
              {week.map((dom, j) => {
                if (dom === null) return <td key={`b${j}`} />;
                const day = traded.get(dom);
                return (
                  <td key={dom} className="py-0.5">
                    {day ? (
                      <Link
                        href={`/lab/trades/day#day-${day.dayOfMonth}`}
                        aria-label={`${day.dateLabel}: ${plural(day.stats.trades, "trade")}, ${resultOf(day.stats.net.r)}`}
                        className={cn(
                          "type-label inline-flex size-7 items-center justify-center rounded-sm font-semibold tabular-nums underline decoration-2 underline-offset-4 outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring",
                          toneOf(day.stats.net.r),
                        )}
                      >
                        {dom}
                      </Link>
                    ) : (
                      <span className="type-label inline-flex size-7 items-center justify-center text-muted-foreground tabular-nums">{dom}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
