"use client";

import { ChevronRight } from "lucide-react";
import { InfoTip } from "@/components/info-tip";
import { useLabPremiumPreview } from "@/components/shell/use-premium-design";
import { splitWeek, type CalendarDay } from "@/lib/calendar/events";
import { cn } from "@/lib/utils";
import { EventCalendar, fmtRange, Restriction, type EventCalendarProps } from "./event-calendar";

/** The Today page's calendar: the premium preview in the lab with `?design=premium`, the current one everywhere else. */
export function TodayCalendar(props: EventCalendarProps) {
  const premium = useLabPremiumPreview();
  return premium ? <PremiumEventCalendar {...props} /> : <EventCalendar {...props} />;
}

/**
 * S7 · the week's releases as dated blocks: the weekday and date anchor each day on the left, today
 * leads, and the days before it fold away. Each release is a row with a fixed time column and what
 * your rule asks under its name. The same releases and restrictions as the current calendar.
 */
function PremiumEventCalendar({ week, sessions, zoneLabel, sampleNote, notLoaded, uncovered }: EventCalendarProps) {
  const sessionLabel = (id: string | null) => sessions.find((s) => s.id === id)?.label ?? "blocked";
  const { earlier, today, later } = splitWeek(week);
  const past = earlier.reduce((n, d) => n + d.rows.length, 0);
  const others = week.unruled ? `${week.unruled} other ${week.unruled === 1 ? "release" : "releases"} this week with no rule of yours. ` : "";
  const source = `Releases your news rules cover, from the official schedules. ${others}${uncovered ? `${uncovered}: no schedule source yet.` : ""}`.trim();
  const day = (d: CalendarDay) => <Day key={d.date} day={d} sessionLabel={sessionLabel} />;
  return (
    <section aria-labelledby="event-calendar" className="card-surface @container/calendar flex min-w-0 flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id="event-calendar" className="type-card-title flex items-center gap-1.5">
          Event calendar
          <InfoTip label="About the event calendar" text={sampleNote ? `${source} ${sampleNote}` : source} />
        </h2>
        <p className="type-label flex items-center gap-2 text-muted-foreground tabular-nums">
          {fmtRange(week.from, week.to)} · {zoneLabel}
          {sampleNote ? <span className="type-micro rounded-sm bg-raised px-2 py-0.5">Sample week</span> : null}
        </p>
      </div>
      {notLoaded ? (
        <p className="type-body text-muted-foreground">The calendar hasn&apos;t been loaded yet. It refreshes once a day from the official schedules.</p>
      ) : week.days.length ? (
        <div className="flex flex-col">
          {today ? day(today) : null}
          {later.map(day)}
          {past ? (
            <details className="group border-t border-hairline pt-1">
              <summary className="type-label inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
                Earlier this week · {past} {past === 1 ? "release" : "releases"}
              </summary>
              {earlier.map(day)}
            </details>
          ) : null}
        </div>
      ) : (
        <p className="type-body text-muted-foreground">No releases your news rules cover this week.</p>
      )}
      {uncovered ? <p className="type-label text-muted-foreground">{uncovered}: no schedule source yet.</p> : null}
    </section>
  );
}

function Day({ day, sessionLabel }: { day: CalendarDay; sessionLabel: (id: string | null) => string }) {
  // "Wed 9 Dec" → "Wed" over "9 Dec"; in a narrow card the date sits on one line above its releases.
  const [weekday, ...date] = day.label.split(" ");
  return (
    <section
      aria-label={day.today ? `Today, ${day.label}` : day.label}
      data-calendar-day={day.date}
      className="grid grid-cols-1 gap-x-4 gap-y-2 border-t border-hairline py-3 @min-[460px]/calendar:grid-cols-[5.5rem_minmax(0,1fr)]"
    >
      <h3 className={cn("flex items-baseline gap-x-2 border-l-2 pl-3 @min-[460px]/calendar:flex-col", day.today ? "border-moonlight" : "border-transparent")}>
        <span className="type-body font-semibold">{day.today ? "Today" : weekday}</span>
        <span className="type-label whitespace-nowrap text-muted-foreground tabular-nums">{day.today ? day.label : date.join(" ")}</span>
      </h3>
      {day.rows.length ? (
        <ul className="flex flex-col gap-3">
          {day.rows.map((row) => (
            <li key={row.key} className="grid min-h-11 grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3">
              <p className="type-body flex flex-col tabular-nums">
                {row.times.map((t) => (
                  <span key={t}>{t}</span>
                ))}
                {row.usualTime ? <span className="type-micro text-muted-foreground">usual</span> : null}
              </p>
              <div className="flex min-w-0 flex-col items-start gap-1">
                <p className="type-body font-medium">
                  {row.name} <span className="type-label font-normal text-muted-foreground">{row.currency}</span>
                </p>
                <Restriction row={row} sessionLabel={sessionLabel} />
                {row.details.some((d) => d !== row.name) ? <p className="type-label text-muted-foreground">{row.details.join(" · ")}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-body text-muted-foreground">No releases your news rules cover.</p>
      )}
    </section>
  );
}
