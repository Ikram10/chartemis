"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { CumulativeRChart } from "@/components/charts/cumulative-r-chart";
import { WinGauge } from "@/components/charts/kpi-visuals";
import { MonthCalendar } from "@/components/month-calendar";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { unitFor, useViewMode } from "@/lib/view-mode";
import { calendarIn, cumulativeIn } from "@/lab/dashboard-data";
import { FIXTURE_TODAY } from "@/lab/system-data";
import { inMode } from "@/lab/trades-data";
import { reportStats, yearCalendar, type CalendarCell } from "@/lab/reports-data";
import { OverviewStatsTable } from "./overview-tab";
import { AmountText, pct, PlainText } from "./stat-parts";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"] as const;
const TINT = {
  win: "bg-[color-mix(in_srgb,var(--color-laurel)_var(--tint-strength),transparent)] text-laurel decoration-solid",
  loss: "bg-[color-mix(in_srgb,var(--color-terracotta)_var(--tint-strength),transparent)] text-terracotta decoration-dashed",
  breakeven: "bg-raised text-muted-foreground decoration-dotted",
} as const;
const WORD = { win: "win", loss: "loss", breakeven: "breakeven" } as const;

function DayCell({ cell, month }: { cell: CalendarCell; month: string }) {
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode);
  if (!cell.result || !cell.net) {
    return <span className="type-micro inline-flex size-6 items-center justify-center text-muted-foreground tabular-nums">{cell.dayOfMonth}</span>;
  }
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={`${cell.dayOfMonth} ${month}: ${WORD[cell.result]}, ${cell.trades} ${cell.trades === 1 ? "trade" : "trades"}`}
        className={cn(
          "type-micro inline-flex size-6 items-center justify-center rounded-sm font-semibold tabular-nums underline decoration-2 underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring",
          TINT[cell.result],
        )}
      >
        {cell.dayOfMonth}
      </TooltipTrigger>
      <TooltipContent>
        <span className="tabular-nums">{unit.full(inMode(cell.net, mode))}</span>
      </TooltipContent>
    </Tooltip>
  );
}

/** The year view (`8d223f09`): twelve small Monday-first months, traded days tinted with a non-colour cue. */
function YearGrid() {
  const year = yearCalendar(2026);
  return (
    <section aria-labelledby="year-grid" className="card-surface flex flex-col gap-4 p-5">
      <div className="flex items-center justify-center gap-3">
        <Button variant="ghost" size="icon-sm" aria-label="Previous year">
          <ChevronLeft aria-hidden strokeWidth={1.5} />
        </Button>
        <h2 id="year-grid" className="type-card-title tabular-nums">
          2026
        </h2>
        <Button variant="ghost" size="icon-sm" aria-label="Next year">
          <ChevronRight aria-hidden strokeWidth={1.5} />
        </Button>
      </div>
      <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
        {year.map((m) => (
          <div key={m.month} className={cn("flex flex-col gap-1 rounded-md p-2", m.month === 11 && "ring-1 ring-foreground/60")}>
            <p className="type-label text-center font-medium">{m.label}</p>
            <table className="w-full table-fixed text-center">
              <caption className="sr-only">{m.label} 2026</caption>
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
                        {cell ? <DayCell cell={cell} month={m.label} /> : null}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <p className="type-label flex flex-wrap justify-center gap-4 text-muted-foreground">
        <span>Win: solid underline</span>
        <span>Loss: dashed</span>
        <span>Breakeven (±0.1R): dotted</span>
      </p>
    </section>
  );
}

/**
 * Calendar (design-direction §2.8, `8d223f09`, `5f76ea24`): the year, then the month with its
 * weekly results, the cumulative chart, the overall evaluation and the statistics table.
 */
const SHOWING = [
  { value: "net", label: "Net" },
  { value: "gross", label: "Gross" },
] as const;

export function CalendarTab() {
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode);
  const s = reportStats();
  const [showing, setShowing] = useState<"net" | "gross">("net");
  // Gross is before costs: shown in $, % and pips only; R is always net (as on Overview).
  const grossAllowed = mode === "currency" || mode === "pips" || mode === "percent";
  const gross = showing === "gross" && grossAllowed;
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
        {!grossAllowed ? <p className="type-label text-muted-foreground">R is always net of costs; gross is shown in $, % and pips.</p> : null}
      </div>
      <YearGrid />
      <section aria-labelledby="month-grid" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-col items-end gap-1 self-end">
          <h2 id="month-grid" className="type-label text-muted-foreground">
            {gross ? "Gross" : "Net"}, November
          </h2>
          <AmountText amount={gross ? s.gross : s.net} className="type-kpi-hero" />
        </div>
        <MonthCalendar year={2026} month={11} days={calendarIn(mode, undefined, gross)} today={FIXTURE_TODAY} unit={unit} />
      </section>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-labelledby="cal-cum" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="cal-cum" className="type-card-title">
            Daily cumulative result
          </h2>
          <CumulativeRChart data={cumulativeIn(mode)} unit={unit} className="h-[240px]" />
        </section>
        <section aria-labelledby="cal-eval" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="cal-eval" className="type-card-title">
            Win rate
          </h2>
          <div className="flex flex-wrap items-center justify-around gap-4">
            <div className="flex flex-col items-center gap-1">
              <PlainText className="text-3xl font-semibold">{pct(s.winRatePct)}</PlainText>
              <span className="type-label text-muted-foreground">win rate · {s.trades} trades</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <WinGauge wins={s.wins} breakevens={s.breakevens} losses={s.losses} className="w-40" />
              <p className="type-label text-muted-foreground tabular-nums">
                {s.wins} wins · {s.breakevens} breakeven · {s.losses} losses
              </p>
            </div>
          </div>
        </section>
      </div>
      <section aria-labelledby="cal-stats" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="cal-stats" className="type-card-title">
          Statistics · 1–19 Nov 2026
        </h2>
        <OverviewStatsTable gross={gross} />
      </section>
    </div>
  );
}
