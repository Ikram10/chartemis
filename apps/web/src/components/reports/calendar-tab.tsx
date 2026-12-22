"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useState, type ReactNode } from "react";
import { CumulativeRChart, type CumulativePoint } from "@/components/charts/cumulative-r-chart";
import { WinSplit } from "@/components/charts/kpi-visuals";
import { MonthCalendar, type CalendarDay } from "@/components/month-calendar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { InfoTip } from "@/components/info-tip";
import { unitIn } from "@/lib/view-mode";
import type { CalendarView, RepCalendarCell } from "@/lib/reports/calendar";
import { OverviewStatsTable } from "./overview-tab";
import { useReports } from "./reports-context";
import { AmountText, pct, PlainText, shownValue, useShownAmountMode } from "./stat-parts";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"] as const;
const TINT = {
  win: "bg-[color-mix(in_srgb,var(--color-laurel)_var(--tint-strength),transparent)] text-laurel decoration-solid",
  loss: "bg-[color-mix(in_srgb,var(--color-terracotta)_var(--tint-strength),transparent)] text-terracotta decoration-dashed",
  breakeven: "bg-raised text-muted-foreground decoration-dotted",
} as const;
const WORD = { win: "win", loss: "loss", breakeven: "breakeven" } as const;

function DayCell({ cell, month, gross }: { cell: RepCalendarCell; month: string; gross: boolean }) {
  const { mode, base, step, currency } = useShownAmountMode();
  const unit = unitIn(mode, step, { currency });
  const amount = gross ? cell.gross : cell.net;
  const v = amount ? shownValue(amount, mode, base) : null;
  // No trades, or no figure in the unit shown (a day with no R, in R): the day stays plain.
  if (!cell.trades || v === null) {
    return <span className="type-micro inline-flex size-6 items-center justify-center text-muted-foreground tabular-nums">{cell.dayOfMonth}</span>;
  }
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={`${cell.dayOfMonth} ${month}: ${cell.result ? WORD[cell.result] : "no result (no R)"}, ${cell.trades} ${cell.trades === 1 ? "trade" : "trades"}`}
        className={cn(
          "type-micro inline-flex size-6 items-center justify-center rounded-sm font-semibold tabular-nums underline decoration-2 underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring",
          // A day with money but no R has no result: no win/loss colour.
          cell.result ? TINT[cell.result] : "bg-raised text-foreground decoration-transparent",
        )}
      >
        {cell.dayOfMonth}
      </TooltipTrigger>
      <TooltipContent>
        <span className="tabular-nums">{unit.full(v)}</span>
      </TooltipContent>
    </Tooltip>
  );
}

function NavButton({ href, label, children }: { href?: string; label: string; children: ReactNode }) {
  return href ? (
    <Link href={href as Route} aria-label={label} className={buttonVariants({ variant: "ghost", size: "icon-sm" })}>
      {children}
    </Link>
  ) : (
    <Button variant="ghost" size="icon-sm" aria-label={label}>
      {children}
    </Button>
  );
}

/** The year view (`8d223f09`): twelve small Monday-first months, traded days tinted with a non-colour cue. */
function YearGrid({ view, gross }: { view: CalendarView; gross: boolean }) {
  return (
    <section aria-labelledby="year-grid" className="card-surface flex flex-col gap-4 p-5">
      <div className="flex items-center justify-center gap-3">
        <NavButton href={view.nav?.prevYear} label="Previous year">
          <ChevronLeft aria-hidden strokeWidth={1.5} />
        </NavButton>
        <h2 id="year-grid" className="type-card-title tabular-nums">
          {view.year}
        </h2>
        <NavButton href={view.nav?.nextYear} label="Next year">
          <ChevronRight aria-hidden strokeWidth={1.5} />
        </NavButton>
      </div>
      <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
        {view.months.map((m) => {
          const href = view.nav?.months[m.month - 1];
          return (
            <div key={m.month} className={cn("flex flex-col gap-1 rounded-md p-2", m.month === view.month && "ring-1 ring-foreground/60")}>
              {href ? (
                <Link
                  href={href as Route}
                  aria-current={m.month === view.month ? "true" : undefined}
                  className="type-label rounded-sm text-center font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {m.label}
                </Link>
              ) : (
                <p className="type-label text-center font-medium">{m.label}</p>
              )}
              <table data-dense className="w-full table-fixed text-center">
                <caption className="sr-only">
                  {m.label} {view.year}
                </caption>
                <thead>
                  <tr>
                    {WEEKDAYS.map((d, i) => (
                      <th key={i} scope="col" className="type-micro font-normal text-muted-foreground">
                        {d}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {m.weeks.map((week, i) => (
                    <tr key={i}>
                      {week.map((cell, j) => (
                        <td key={j} className="py-px">
                          {cell ? <DayCell cell={cell} month={m.label} gross={gross} /> : null}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
      <p className="type-label flex flex-wrap justify-center gap-4 text-muted-foreground">
        <span>Win: solid underline</span>
        <span>Loss: dashed</span>
        <span>Breakeven (±0.1R): dotted</span>
      </p>
    </section>
  );
}

const SHOWING = [
  { value: "net", label: "Net" },
  { value: "gross", label: "Gross" },
] as const;

/**
 * Calendar (design-direction §2.8, `8d223f09`, `5f76ea24`): the year, then the month with its
 * weekly results, the cumulative chart, the overall evaluation and the statistics table. The year
 * and month come in `view`; the chart, win rate and statistics are the provider's figures, which
 * cover the month shown.
 */
export function CalendarTab({ view, statsLabel }: { view: CalendarView; statsLabel: string }) {
  const { mode, base, step, currency } = useShownAmountMode();
  const unit = unitIn(mode, step, { currency });
  const { figures } = useReports();
  const s = figures.stats;
  const [showing, setShowing] = useState<"net" | "gross">("net");
  // Gross is before costs: shown in $, % and pips only; R is always net (as on Overview).
  const grossAllowed = mode === "currency" || mode === "pips" || mode === "percent";
  const gross = showing === "gross" && grossAllowed;

  const days: Record<number, CalendarDay> = {};
  for (const cell of view.months[view.month - 1]!.weeks.flat()) {
    if (!cell) continue;
    if (!cell.trades) {
      if (cell.journaled) days[cell.dayOfMonth] = { journaled: true };
      continue;
    }
    const amount = gross ? cell.gross : cell.net;
    const v = amount ? shownValue(amount, mode, base) : null;
    // Colour follows the day's net R; a day with no R keeps its money and pips, uncoloured.
    const r = cell.net?.r;
    // The day's result as the builder decided it, on the selection's breakeven band (Q46).
    days[cell.dayOfMonth] = { ...(r !== null && r !== undefined ? { r, result: cell.result } : {}), ...(v !== null ? { value: v } : {}), trades: cell.trades, journaled: cell.journaled };
  }

  const cumulative: CumulativePoint[] = [{ day: "Start", r: 0, value: 0, cumulative: 0 }];
  for (const t of figures.trades) {
    const v = shownValue(t.amount, mode, base);
    // A trade with no R has no point in R (never 0R); in money and pips it counts.
    if (v === null) continue;
    cumulative.push({ day: t.label, r: t.amount.r ?? 0, value: v, cumulative: cumulative.at(-1)!.cumulative + v });
  }
  const monthAmount = gross ? view.monthGross : view.monthNet;
  const nav = view.nav;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="type-micro text-muted-foreground">Results showing</p>
        <Select items={SHOWING} value={gross ? "gross" : "net"} onValueChange={(v) => v && setShowing(v as "net" | "gross")} disabled={!grossAllowed}>
          <SelectTrigger aria-label="Results showing" className="h-8 w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SHOWING.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!grossAllowed ? <InfoTip label="Why only net" text="R is always net of costs; gross is shown in $, % and pips." /> : null}
      </div>
      <YearGrid view={view} gross={gross} />
      <section aria-labelledby="month-grid" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-col items-end gap-1 self-end">
          <h2 id="month-grid" className="type-label text-muted-foreground">
            {gross ? "Gross" : "Net"}, {view.monthLabel}
          </h2>
          {monthAmount ? <AmountText amount={monthAmount} className="type-kpi-hero" /> : <span className="type-kpi-hero text-muted-foreground">—</span>}
        </div>
        <MonthCalendar
          year={view.year}
          month={view.month}
          days={days}
          today={view.today}
          unit={unit}
          nav={nav ? { prev: nav.prevMonth as Route, next: nav.nextMonth as Route, current: nav.currentMonth as Route } : undefined}
          isCurrentMonth={view.today !== undefined}
        />
      </section>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-labelledby="cal-cum" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="cal-cum" className="type-card-title">
            Daily cumulative result
          </h2>
          <CumulativeRChart data={cumulative} unit={unit} className="h-[240px]" />
        </section>
        <section aria-labelledby="cal-eval" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="cal-eval" className="type-card-title">
            Win rate
          </h2>
          <div className="flex flex-wrap items-center justify-around gap-4">
            <div className="flex flex-col items-center gap-1">
              <PlainText className="type-kpi">{pct(s.winRatePct)}</PlainText>
              <span className="type-label text-muted-foreground">win rate · {s.withR === s.trades ? `${s.trades} trades` : `${s.withR} of ${s.trades} trades with R`}</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <WinSplit wins={s.wins} breakevens={s.breakevens} losses={s.losses} className="w-40" />
              <p className="type-label text-muted-foreground tabular-nums">
                {s.wins} wins · {s.breakevens} breakeven · {s.losses} losses
              </p>
            </div>
          </div>
        </section>
      </div>
      <section aria-labelledby="cal-stats" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="cal-stats" className="type-card-title">
          Statistics · {statsLabel}
        </h2>
        <OverviewStatsTable gross={gross} />
      </section>
    </div>
  );
}
