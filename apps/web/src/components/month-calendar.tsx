"use client";

import { ChevronLeft, ChevronRight, NotebookPen } from "lucide-react";
import { useState } from "react";
import { resultOf } from "@/components/result-badge";
import type { Route } from "next";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CALENDAR_SCALE_FLOOR_R, calendarTint } from "@/lib/calendar-tint";
import { shownSign } from "@/lib/format";
import { unitFor, type Unit } from "@/lib/view-mode";

export interface CalendarDay {
  /** Net R for the day; omit for a day without trades. */
  readonly r?: number;
  /** The day's result in the unit shown; defaults to `r`. Win/loss colour always follows `r`. */
  readonly value?: number;
  readonly trades?: number;
  /** A journal entry exists for the day (no-trade days can be journaled too). */
  readonly journaled?: boolean;
  /** The day's result as the caller decided it (its accounts' breakeven band, Q46); by default from `r` at ±0.1R. */
  readonly result?: "win" | "loss" | "breakeven" | null;
}

export interface MonthCalendarProps {
  readonly year: number;
  /** 1–12 */
  readonly month: number;
  /** Keyed by day of month. */
  readonly days: Readonly<Record<number, CalendarDay>>;
  /** Day of month to mark as today. */
  readonly today?: number;
  /** View-mode unit for the amounts; R by default. */
  readonly unit?: Unit;
  /** Month links (`?month=YYYY-MM`); without them the controls are drawn but inert (lab). */
  readonly nav?: { readonly prev: Route; readonly next: Route; readonly current: Route };
  /** The month shown is the current one: "This month" is marked current, not a link. */
  readonly isCurrentMonth?: boolean;
  /** One Dashboard column (V1.1 P1-2): short cells with the day's figure only; counts and the journal mark stay for screen readers. */
  readonly compact?: boolean;
  /** Opt-in V4B container-responsive compact mode: adapts to card width from 303px phone to 720px+ desktop without overflow. */
  readonly responsive?: boolean;
  readonly className?: string;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const WEEKDAYS_SHORT = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
const WEEKDAYS_NARROW = ["M", "T", "W", "T", "F", "S", "S"] as const;

/**
 * No borders (design refresh Phase 3, Ikram 8 Dec 2026): a traded day is tinted in its result
 * colour, stronger the bigger the day (`calendarTint`), and its text is ink with a sign, so
 * colour is never alone. A breakeven day keeps a dotted edge; an empty day is a faint well.
 */
const CELL = {
  win: "",
  loss: "",
  breakeven: "outline-1 -outline-offset-1 outline-dotted outline-muted-foreground/60",
  // A day with no trades has no fill (UI upgrade PR 4), so only traded days read as data.
  empty: "",
} as const;

const TINT_COLOUR = { win: "var(--color-laurel)", loss: "var(--color-terracotta)" } as const;

/** Text on a tinted day is ink (4.5:1 up to the strongest tint); a breakeven or untinted day stays muted. */
const TEXT = { win: "text-foreground", loss: "text-foreground", breakeven: "text-muted-foreground" } as const;

/** The week column keeps the result colours: it sits on the plain card, not on a tint. */
const WEEK_TEXT = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** On a phone a day shows its sign, not its figure (V1.1 P0-8): a cue beside the colour, never colour alone. */
const SIGN = { win: "+", loss: "−", breakeven: "=" } as const;

/**
 * Month grid with a weekly-total column and a journal mark on logged days (design-direction
 * §2.2). Month navigation is shown here; it is wired when the calendar gets real data.
 */
export function MonthCalendar({ year, month, days, today, unit = unitFor("r"), nav, isCurrentMonth = false, compact = false, responsive = false, className }: MonthCalendarProps) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday-first
  const cells: (number | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const title = first.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  // On a phone or compact container, clicking/tapping a traded day shows its full figure under the grid.
  const [picked, setPicked] = useState<number | null>(null);
  const dayName = (day: number) =>
    new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const summary = (day: number) => {
    const d = days[day];
    if (!d?.trades && d?.r === undefined) return null;
    const figure = d.r !== undefined ? unit.full(d.value ?? d.r) : d.value !== undefined ? unit.full(d.value) : "No R";
    return `${dayName(day)}: ${figure} · ${plural(d.trades ?? 0, "trade")}${d.journaled ? " · Journaled" : ""}`;
  };
  const pickedText = picked === null ? null : summary(picked);
  // The month's biggest day by |R| sets the full tint.
  const maxAbs = Math.max(CALENDAR_SCALE_FLOOR_R, ...Object.values(days).map((d) => (d.r === undefined ? 0 : Math.abs(d.r))));

  if (responsive) {
    return (
      <div data-calendar-responsive="v4b" className={cn("@container flex min-w-0 flex-col gap-2.5", className)}>
        {nav ? (
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <Link
                href={nav.prev}
                scroll={false}
                aria-label="Previous month"
                className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11")}
              >
                <ChevronLeft aria-hidden strokeWidth={1.5} />
              </Link>
              <p className="type-card-title min-w-28 text-center text-sm @[420px]:min-w-36 @[420px]:text-base" aria-live="polite">
                {title}
              </p>
              <Link
                href={nav.next}
                scroll={false}
                aria-label="Next month"
                className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11")}
              >
                <ChevronRight aria-hidden strokeWidth={1.5} />
              </Link>
            </div>
            {isCurrentMonth ? (
              <span aria-current="true" className="type-label text-muted-foreground">
                This month
              </span>
            ) : (
              <Link
                href={nav.current}
                scroll={false}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-sm:min-h-11 pointer-coarse:min-h-11")}
              >
                This month
              </Link>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" aria-label="Previous month" disabled>
                <ChevronLeft aria-hidden strokeWidth={1.5} />
              </Button>
              <p className="type-card-title min-w-28 text-center text-sm @[420px]:min-w-36 @[420px]:text-base">{title}</p>
              <Button variant="ghost" size="icon-sm" aria-label="Next month" disabled>
                <ChevronRight aria-hidden strokeWidth={1.5} />
              </Button>
            </div>
            <Button variant="outline" size="sm" disabled>
              This month
            </Button>
          </div>
        )}
        {/* Narrow layout: active below 340px always, and below 380px on phones (< sm) or coarse pointers so every day target stays >= 44×44px. */}
        <div
          data-calendar-narrow="v4b"
          role="region"
          aria-label={`${title}: ${unit.netName} per day and per week`}
          className="flex flex-col gap-1.5 @[340px]:sm:pointer-fine:hidden @[380px]:hidden"
        >
          <div aria-hidden="true" className="grid grid-cols-7 gap-[1px]">
            {WEEKDAYS.map((d, i) => (
              <div key={d} className="type-micro pb-0.5 text-center text-muted-foreground">
                {WEEKDAYS_NARROW[i]}
              </div>
            ))}
          </div>
          {weeks.map((week, index) => {
            const traded = week.filter((d): d is number => d !== null && (days[d]?.r !== undefined || days[d]?.value !== undefined));
            const totalShown = traded.reduce((sum, d) => sum + (days[d]!.value ?? days[d]!.r ?? 0), 0);
            const count = traded.reduce((sum, d) => sum + (days[d]!.trades ?? 0), 0);
            const future = today !== undefined && traded.length === 0 && week.every((d) => d === null || d > today);
            const weekTone = WEEK_TEXT[shownSign(totalShown) > 0 ? "win" : shownSign(totalShown) < 0 ? "loss" : "breakeven"];
            return (
              <div key={index} role="group" aria-label={`Week ${index + 1}`} className="flex flex-col gap-1">
                <div className="grid grid-cols-7 gap-[1px]">
                  {week.map((day, column) => {
                    if (day === null) return <div key={`blank-${column}`} aria-hidden="true" className={future ? "h-8" : "h-12"} />;
                    const data = days[day];
                    const r = data?.r;
                    const result = r === undefined ? null : data?.result !== undefined ? data.result : resultOf(r);
                    const isToday = day === today;
                    const tinted = r !== undefined && (result === "win" || result === "loss");
                    const daySummary = summary(day);
                    return (
                      <div
                        key={day}
                        data-calendar-day={day}
                        aria-current={isToday ? "date" : undefined}
                        className={cn(
                          "relative flex flex-col justify-between rounded-md px-1 py-1",
                          future ? "h-8" : "min-h-12",
                          CELL[result ?? "empty"],
                          picked === day && "outline-2 outline-foreground",
                        )}
                        style={tinted ? { backgroundColor: `color-mix(in srgb, ${TINT_COLOUR[result as "win" | "loss"]} ${(calendarTint(r!, maxAbs) * 100).toFixed(1)}%, transparent)` } : undefined}
                      >
                        {daySummary ? (
                          <button
                            type="button"
                            data-calendar-day-btn={day}
                            aria-label={daySummary}
                            aria-pressed={picked === day}
                            onClick={() => setPicked((p) => (p === day ? null : day))}
                            className="absolute inset-0 min-h-11 min-w-11 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        ) : null}
                        <div className="flex items-center justify-between gap-0.5">
                          <span
                            className={cn(
                              "inline-flex size-4 items-center justify-center rounded-full text-[11px] leading-none font-medium tabular-nums",
                              isToday ? "bg-foreground font-semibold text-background" : tinted ? "text-foreground" : "text-muted-foreground",
                            )}
                          >
                            {day}
                            {isToday ? <span className="sr-only"> (today)</span> : null}
                          </span>
                          {data?.journaled ? (
                            <NotebookPen aria-label="Journaled" strokeWidth={1.5} className="size-2.5 shrink-0 text-muted-foreground" />
                          ) : null}
                        </div>
                        {r !== undefined && result ? (
                          <div className="flex items-baseline justify-between gap-0.5">
                            <span aria-hidden="true" className={cn("text-xs leading-none font-semibold", TEXT[result])}>
                              {SIGN[result]}
                            </span>
                            {data?.trades ? (
                              <span className={cn("text-[10px] leading-none tabular-nums", tinted ? "text-foreground/80" : "text-muted-foreground")}>
                                <span aria-hidden="true">{data.trades}t</span>
                                <span className="sr-only">{plural(data.trades, "trade")}</span>
                              </span>
                            ) : null}
                          </div>
                        ) : data?.trades ? (
                          <div className="flex items-baseline justify-between gap-0.5">
                            <span className="text-[10px] leading-none font-medium text-muted-foreground">No R</span>
                            <span className="text-[10px] leading-none tabular-nums text-muted-foreground">
                              <span aria-hidden="true">{data.trades}t</span>
                              <span className="sr-only">{plural(data.trades, "trade")}</span>
                            </span>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                {future ? null : (
                  <div className="flex items-center justify-between border-b border-hairline/60 px-1 pb-1 text-[11px] leading-4 tabular-nums">
                    <span className="text-muted-foreground">Week {index + 1}</span>
                    {count > 0 ? (
                      <span className="flex items-center gap-1.5">
                        <span className={cn("font-semibold", weekTone)}>{unit.full(totalShown)}</span>
                        <span className="text-muted-foreground">{plural(count, "trade")}</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Standard & compact desktop 8-column table (Mon–Sun + Week): >= 340px on fine desktop, >= 380px on mobile/coarse pointers. */}
        <table
          data-calendar-table="v4b"
          className="hidden w-full table-fixed border-separate border-spacing-[1px] @[340px]:sm:pointer-fine:table @[380px]:table @[480px]:border-spacing-1"
        >
          <caption className="sr-only">
            {title}: {unit.netName} per day and per week
          </caption>
          <colgroup>
            {WEEKDAYS.map((d) => (
              <col key={d} className="w-[12.2%]" />
            ))}
            <col className="w-[14.6%]" />
          </colgroup>
          <thead>
            <tr>
              {WEEKDAYS.map((d, i) => (
                <th key={d} scope="col" className="type-micro pb-1 text-left text-muted-foreground">
                  <span aria-hidden="true" className="@[480px]:hidden">
                    {WEEKDAYS_SHORT[i]}
                  </span>
                  <span aria-hidden="true" className="hidden @[480px]:inline">
                    {d}
                  </span>
                  <span className="sr-only">{d}</span>
                </th>
              ))}
              <th scope="col" className="type-micro pb-1 text-right text-muted-foreground">
                <span aria-hidden="true" className="@[480px]:hidden">
                  Wk
                </span>
                <span aria-hidden="true" className="hidden @[480px]:inline">
                  Week
                </span>
                <span className="sr-only">Week</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, index) => {
              const traded = week.filter((d): d is number => d !== null && (days[d]?.r !== undefined || days[d]?.value !== undefined));
              const totalShown = traded.reduce((sum, d) => sum + (days[d]!.value ?? days[d]!.r ?? 0), 0);
              const count = traded.reduce((sum, d) => sum + (days[d]!.trades ?? 0), 0);
              const future = today !== undefined && traded.length === 0 && week.every((d) => d === null || d > today);
              const rowHeight = future ? "h-8 py-1" : "h-[54px] @[480px]:h-[66px]";
              const weekTone = WEEK_TEXT[shownSign(totalShown) > 0 ? "win" : shownSign(totalShown) < 0 ? "loss" : "breakeven"];
              return (
                <tr key={index}>
                  {week.map((day, column) => {
                    if (day === null) return <td key={`blank-${column}`} aria-hidden="true" />;
                    const data = days[day];
                    const r = data?.r;
                    const result = r === undefined ? null : data?.result !== undefined ? data.result : resultOf(r);
                    const isToday = day === today;
                    const tinted = r !== undefined && (result === "win" || result === "loss");
                    const daySummary = summary(day);
                    return (
                      <td
                        key={day}
                        data-calendar-day={day}
                        title={daySummary ?? undefined}
                        aria-current={isToday ? "date" : undefined}
                        className={cn(
                          "relative rounded-md px-0.5 py-1 align-top @[480px]:px-1.5 @[480px]:py-1.5",
                          rowHeight,
                          CELL[result ?? "empty"],
                          picked === day && "outline-2 outline-foreground @[480px]:pointer-fine:outline-none",
                        )}
                        style={tinted ? { backgroundColor: `color-mix(in srgb, ${TINT_COLOUR[result as "win" | "loss"]} ${(calendarTint(r!, maxAbs) * 100).toFixed(1)}%, transparent)` } : undefined}
                      >
                        {daySummary ? (
                          <button
                            type="button"
                            data-calendar-day-btn={day}
                            aria-label={daySummary}
                            aria-pressed={picked === day}
                            onClick={() => setPicked((p) => (p === day ? null : day))}
                            className="absolute inset-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring @[480px]:pointer-fine:hidden"
                          />
                        ) : null}
                        <div className="flex items-center justify-between gap-0.5">
                          <span
                            className={cn(
                              "inline-flex size-4 items-center justify-center rounded-full text-[11px] leading-none font-medium tabular-nums @[480px]:size-5 @[480px]:text-[12px]",
                              isToday ? "bg-foreground font-semibold text-background" : tinted ? "text-foreground" : "text-muted-foreground",
                            )}
                          >
                            {day}
                            {isToday ? <span className="sr-only"> (today)</span> : null}
                          </span>
                          {data?.journaled ? (
                            <NotebookPen
                              aria-label="Journaled"
                              strokeWidth={1.5}
                              className="size-2.5 shrink-0 text-muted-foreground @[480px]:size-3.5"
                            />
                          ) : null}
                        </div>
                        {/* Compact desktop (340–479px) and wide calendar (>= 480px): signed result + trade count. */}
                        {r !== undefined && result ? (
                          <div className="mt-0.5 flex flex-col @[480px]:mt-1">
                            <span className={cn("text-[9.5px] leading-3.5 font-semibold tracking-tight tabular-nums @[400px]:text-[11px] @[400px]:tracking-normal @[480px]:hidden", TEXT[result])}>
                              <span aria-hidden="true">
                                {shownSign(data?.value ?? r, 1) > 0 ? "+" : ""}
                                {unit.tick(data?.value ?? r, 0.1)}
                              </span>
                              <span className="sr-only">{unit.full(data?.value ?? r)}</span>
                            </span>
                            <span className={cn("hidden text-xs leading-4 font-semibold tabular-nums @[480px]:inline", TEXT[result])}>
                              {unit.full(data?.value ?? r)}
                            </span>
                            <span className={cn("text-[10px] leading-3 tabular-nums @[480px]:hidden", tinted ? "text-foreground/80" : "text-muted-foreground")}>
                              <span aria-hidden="true">{data?.trades ?? 0}t</span>
                              <span className="sr-only">{plural(data?.trades ?? 0, "trade")}</span>
                            </span>
                            <span className={cn("hidden text-[11px] leading-4 tabular-nums @[480px]:inline", tinted ? "text-foreground/80" : "text-muted-foreground")}>
                              {plural(data?.trades ?? 0, "trade")}
                            </span>
                          </div>
                        ) : data?.trades ? (
                          <div className="mt-0.5 flex flex-col @[480px]:mt-1">
                            <span className="text-[9.5px] leading-3.5 font-semibold tracking-tight tabular-nums text-muted-foreground @[400px]:text-[11px] @[400px]:tracking-normal @[480px]:hidden">
                              {data.value !== undefined ? unit.tick(data.value, 0.1) : "No R"}
                            </span>
                            <span className="hidden text-xs leading-4 font-semibold tabular-nums text-muted-foreground @[480px]:inline">
                              {data.value !== undefined ? unit.full(data.value) : "No R"}
                            </span>
                            <span className="text-[10px] leading-3 tabular-nums text-muted-foreground @[480px]:hidden">
                              <span aria-hidden="true">{data.trades}t</span>
                              <span className="sr-only">{plural(data.trades, "trade")}</span>
                            </span>
                            <span className="hidden text-[11px] leading-4 tabular-nums text-muted-foreground @[480px]:inline">
                              {plural(data.trades, "trade")}
                            </span>
                          </div>
                        ) : null}
                      </td>
                    );
                  })}
                  <td data-calendar-week={index + 1} className={cn("px-0.5 py-1 text-right align-top @[480px]:px-1.5 @[480px]:py-1.5", rowHeight)}>
                    <p className="type-micro hidden text-muted-foreground @[480px]:block">Week {index + 1}</p>
                    {future ? null : count > 0 ? (
                      <>
                        <p className={cn("text-[9.5px] leading-3.5 font-semibold tracking-tight tabular-nums @[400px]:text-[11px] @[400px]:tracking-normal @[480px]:hidden", weekTone)}>
                          <span aria-hidden="true">
                            {shownSign(totalShown, 1) > 0 ? "+" : ""}
                            {unit.tick(totalShown, 0.1)}
                          </span>
                          <span className="sr-only">{unit.full(totalShown)}</span>
                        </p>
                        <p className={cn("mt-0.5 hidden text-xs leading-4 font-semibold tabular-nums @[480px]:block", weekTone)}>
                          {unit.full(totalShown)}
                        </p>
                      </>
                    ) : null}
                    {today !== undefined && week.every((d) => d === null || d > today) ? null : (
                      <>
                        <p className="text-[10px] leading-3 tabular-nums text-muted-foreground @[480px]:hidden">
                          {count === 0 ? "—" : (
                            <>
                              <span aria-hidden="true">{count}t</span>
                              <span className="sr-only">{plural(count, "trade")}</span>
                            </>
                          )}
                        </p>
                        <p className="hidden text-[11px] leading-4 tabular-nums text-muted-foreground @[480px]:block">
                          {count === 0 ? "—" : plural(count, "trade")}
                        </p>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p aria-live="polite" className="type-label min-h-5 text-muted-foreground tabular-nums @[480px]:pointer-fine:hidden">
          {pickedText ?? "Select a day to see its full result."}
        </p>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {nav ? (
        <div className="flex flex-wrap items-center gap-2">
          <Link href={nav.prev} scroll={false} aria-label="Previous month" className={buttonVariants({ variant: "ghost", size: "icon-sm" })}>
            <ChevronLeft aria-hidden strokeWidth={1.5} />
          </Link>
          <p className="type-card-title min-w-36 text-center" aria-live="polite">
            {title}
          </p>
          <Link href={nav.next} scroll={false} aria-label="Next month" className={buttonVariants({ variant: "ghost", size: "icon-sm" })}>
            <ChevronRight aria-hidden strokeWidth={1.5} />
          </Link>
          {isCurrentMonth ? (
            <span aria-current="true" className="type-label ml-2 text-muted-foreground">
              This month
            </span>
          ) : (
            <Link href={nav.current} scroll={false} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "ml-2")}>
              This month
            </Link>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="icon-sm" aria-label="Previous month" disabled>
            <ChevronLeft aria-hidden strokeWidth={1.5} />
          </Button>
          <p className="type-card-title min-w-36 text-center">{title}</p>
          <Button variant="ghost" size="icon-sm" aria-label="Next month" disabled>
            <ChevronRight aria-hidden strokeWidth={1.5} />
          </Button>
          <Button variant="outline" size="sm" className="ml-2" disabled>
            This month
          </Button>
        </div>
      )}
      <table className="w-full table-fixed border-separate border-spacing-1">
        <caption className="sr-only">
          {title}: {unit.netName} per day and per week
        </caption>
        <thead>
          <tr>
            {WEEKDAYS.map((d) => (
              <th key={d} scope="col" className="type-micro pb-1 text-left text-muted-foreground">
                {d}
              </th>
            ))}
            <th scope="col" className="type-micro pb-1 text-right text-muted-foreground">
              Week
            </th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, index) => {
            // A traded day counts in the week whether or not it has an R (a no-R day still has money).
            const traded = week.filter((d): d is number => d !== null && (days[d]?.r !== undefined || days[d]?.value !== undefined));
            const totalShown = traded.reduce((sum, d) => sum + (days[d]!.value ?? days[d]!.r ?? 0), 0);
            const count = traded.reduce((sum, d) => sum + (days[d]!.trades ?? 0), 0);
            // V1.1 P1-2: a week wholly after today, with nothing in it, folds to a slim row.
            const future = today !== undefined && traded.length === 0 && week.every((d) => d === null || d > today);
            const height = future ? "h-8 py-1" : compact ? "h-12" : "h-21";
            return (
              <tr key={index}>
                {week.map((day, column) => {
                  if (day === null) return <td key={`blank-${column}`} aria-hidden />;
                  const data = days[day];
                  const r = data?.r;
                  const result = r === undefined ? null : data?.result !== undefined ? data.result : resultOf(r);
                  const isToday = day === today;
                  const tinted = r !== undefined && (result === "win" || result === "loss");
                  return (
                    <td
                      key={day}
                      aria-current={isToday ? "date" : undefined}
                      className={cn("relative rounded-md align-top max-sm:h-12 max-sm:p-1", compact ? "px-0.5 py-1" : "p-2", height, CELL[result ?? "empty"], picked === day && "max-sm:outline-2 max-sm:outline-foreground")}
                      style={tinted ? { backgroundColor: `color-mix(in srgb, ${TINT_COLOUR[result as "win" | "loss"]} ${(calendarTint(r!, maxAbs) * 100).toFixed(1)}%, transparent)` } : undefined}
                    >
                      {summary(day) ? (
                        <button
                          type="button"
                          aria-label={summary(day)!}
                          aria-pressed={picked === day}
                          onClick={() => setPicked((p) => (p === day ? null : day))}
                          className="absolute inset-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring sm:hidden"
                        />
                      ) : null}
                      <div className="flex items-start justify-between">
                        <span
                          className={cn(
                            "type-label inline-flex size-5 items-center justify-center rounded-full",
                            isToday ? "bg-foreground font-semibold text-background" : tinted ? "text-foreground" : "text-muted-foreground",
                          )}
                        >
                          {day}
                          {isToday ? <span className="sr-only"> (today)</span> : null}
                        </span>
                        {data?.journaled ? (
                          <NotebookPen aria-label="Journaled" strokeWidth={1.5} className={cn("size-3.5 text-muted-foreground max-sm:hidden", compact && "hidden")} />
                        ) : null}
                      </div>
                      {r !== undefined && result ? (
                        <span aria-hidden className={cn("block pl-1 text-sm leading-4 font-semibold sm:hidden", TEXT[result])}>
                          {SIGN[result]}
                        </span>
                      ) : null}
                      {/* The figures stay for screen readers on a phone; 40px cells can't show them. */}
                      {r !== undefined && result ? (
                        <div className={cn("flex flex-col max-sm:sr-only", compact ? "mt-0.5" : "mt-2")}>
                          {compact ? (
                            // One Dashboard column: a short signed figure that fits the cell ("+0.9R", "+$1k"); the full figure is read out.
                            <span className={cn("text-[11px] leading-4 font-semibold tabular-nums", TEXT[result])}>
                              <span aria-hidden className="max-sm:hidden">{shownSign(data?.value ?? r, 1) > 0 ? "+" : ""}{unit.tick(data?.value ?? r, 0.1)}</span>
                              <span className="sr-only">{unit.full(data?.value ?? r)}</span>
                            </span>
                          ) : (
                            <span className={cn("text-sm font-semibold tabular-nums", TEXT[result])}>{unit.full(data?.value ?? r)}</span>
                          )}
                          <span className={cn("type-label tabular-nums", tinted ? "text-foreground" : "text-muted-foreground", compact && "sr-only")}>
                            {plural(data?.trades ?? 0, "trade")}
                          </span>
                        </div>
                      ) : data?.trades ? (
                        // Trades with no R: no result colour; money and pips still show, R reads "No R" (never 0R).
                        <div className={cn("flex flex-col max-sm:sr-only", compact ? "mt-0.5" : "mt-2")}>
                          <span className={cn("font-semibold tabular-nums text-muted-foreground", compact ? "text-[11px] leading-4" : "text-sm")}>{data.value !== undefined ? (compact ? unit.tick(data.value, 0.1) : unit.full(data.value)) : "No R"}</span>
                          <span className={cn("type-label text-muted-foreground tabular-nums", compact && "sr-only")}>{plural(data.trades, "trade")}</span>
                        </div>
                      ) : null}
                    </td>
                  );
                })}
                <td className={cn("text-right align-top max-sm:h-12 max-sm:px-0 max-sm:py-1", compact ? "p-1" : "p-2", height)}>
                  <p className={cn("type-micro text-muted-foreground max-sm:sr-only", compact && "sr-only")}>Week {index + 1}</p>
                  {future ? null : count > 0 ? (
                    // A week's total is coloured by its sign as shown (Q76), never by the ±0.1R band.
                    <p className={cn("font-semibold tabular-nums max-sm:text-[11px]", compact ? "text-xs" : "mt-1 text-sm", WEEK_TEXT[shownSign(totalShown) > 0 ? "win" : shownSign(totalShown) < 0 ? "loss" : "breakeven"])}>{unit.full(totalShown)}</p>
                  ) : null}
                  {today !== undefined && week.every((d) => d === null || d > today) ? null : (
                    <p className={cn("type-label text-muted-foreground tabular-nums", count === 0 ? "mt-1" : "max-sm:sr-only", compact && count > 0 && "sr-only")}>
                      {count === 0 ? "—" : plural(count, "trade")}
                    </p>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p aria-live="polite" className="type-label min-h-5 text-muted-foreground tabular-nums sm:hidden">
        {pickedText ?? "Tap a day to see its result."}
      </p>
    </div>
  );
}
