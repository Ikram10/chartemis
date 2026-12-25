"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useState, type ReactNode } from "react";
import { MonthCalendar, type CalendarDay } from "@/components/month-calendar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { InfoTip } from "@/components/info-tip";
import { unitIn } from "@/lib/view-mode";
import type { CalendarView, RepCalendarCell } from "@/lib/reports/calendar";
import { AmountText, shownValue, useShownAmountMode } from "./stat-parts";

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

/**
 * The year (`8d223f09`): its months with trades as small Monday-first grids, traded days tinted with a
 * non-colour cue. Empty months aren't drawn, and the month above isn't drawn twice when it is the only one.
 */
function YearGrid({ view, gross }: { view: CalendarView; gross: boolean }) {
  const traded = view.months.filter((m) => m.weeks.some((w) => w.some((c) => c?.trades)));
  const others = traded.filter((m) => m.month !== view.month);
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
      {others.length ? null : (
        <p className="type-label text-center text-muted-foreground">{traded.length ? `${view.monthLabel} is the only month with trades in ${view.year}.` : `No trades in ${view.year}.`}</p>
      )}
      {others.length ? <>
      <div className="mx-auto grid w-full max-w-[1360px] grid-cols-1 justify-center gap-x-6 gap-y-5 sm:grid-cols-[repeat(auto-fit,minmax(240px,320px))]">
        {traded.map((m) => {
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
      </> : null}
    </section>
  );
}

const SHOWING = [
  { value: "net", label: "Net" },
  { value: "gross", label: "Gross" },
] as const;

/**
 * Calendar (design-direction §2.8, `8d223f09`): the month with its weekly results, then the year's other
 * months that have trades. The charts and statistics live on Performance (25 Dec 2026).
 */
export function CalendarTab({ view }: { view: CalendarView }) {
  const { mode, base, step, currency } = useShownAmountMode();
  const unit = unitIn(mode, step, { currency });
  const [showing, setShowing] = useState<"net" | "gross">("net");
  // Gross is before costs: shown in $, % and pips only; R is always net (as on Performance).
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
      <section aria-labelledby="month-grid" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-1">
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
      <YearGrid view={view} gross={gross} />
    </div>
  );
}
