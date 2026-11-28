import { Ban, Clock, Info } from "lucide-react";
import type { WeekCalendar, WeekEvent } from "@/lib/calendar/events";
import { cn } from "@/lib/utils";

/**
 * This week's economic calendar with your news rules applied (Phase 4D-ii; design-direction §2.6).
 * The calendar's own impact label is never shown: only your rules decide. Decided 28 Nov 2026:
 * - Q37: a blocking release outside every session of yours blocks nothing; it is shown as information.
 * - Q38: open positions are flagged "close before high impact" at the cancel time.
 * - Q116: the cancel lead time applies to the ± N min windows too.
 */

const OCHRE_CHIP =
  "type-label inline-flex items-center gap-1.5 rounded-sm bg-[color-mix(in_srgb,var(--color-ochre)_var(--tint-strength),transparent)] px-2 py-1 text-ochre tabular-nums";

function Restriction({ event, sessionLabel }: { event: WeekEvent; sessionLabel: (id: string | null) => string }) {
  const r = event.restriction;
  const cancel = "cancelPendingAt" in r && r.cancelPendingAt ? <span className="type-label text-muted-foreground tabular-nums">Cancel pending limits at {r.cancelPendingAt}</span> : null;
  if (r.kind === "session-blocked") {
    const close = <span className="type-label text-muted-foreground tabular-nums">Open positions: close before high impact{r.cancelPendingAt ? ` by ${r.cancelPendingAt}` : ` by ${event.time}`}</span>;
    if (r.session === null) {
      return (
        <span className="flex flex-col items-start gap-1">
          <span className="type-label inline-flex items-center gap-1.5 text-moonlight">
            <Info aria-hidden strokeWidth={2} className="size-3.5" /> {r.matched} outside your sessions: no session to block.
          </span>
          {cancel}
          {close}
        </span>
      );
    }
    return (
      <span className="flex flex-col items-start gap-1">
        <span className={OCHRE_CHIP}>
          <Ban aria-hidden strokeWidth={2} className="size-3.5" />
          No trading the {sessionLabel(r.session)} session ({r.matched})
        </span>
        {cancel}
        {close}
      </span>
    );
  }
  if (r.kind === "no-entries") {
    return (
      <span className="flex flex-col items-start gap-1">
        <span className={OCHRE_CHIP}>
          <Clock aria-hidden strokeWidth={2} className="size-3.5" /> No new entries {r.from}–{r.to} ({r.matched})
        </span>
        {cancel}
      </span>
    );
  }
  if (r.kind === "warning") {
    return (
      <span className="type-label inline-flex items-center gap-1.5 text-moonlight">
        <Info aria-hidden strokeWidth={2} className="size-3.5" /> Not a rule: {r.reason}
      </span>
    );
  }
  return null;
}

export interface EventCalendarProps {
  readonly week: WeekCalendar;
  /** Your sessions, for the blocked session's name. */
  readonly sessions: readonly { readonly id: string; readonly label: string }[];
  /** e.g. "UK times" */
  readonly zoneLabel: string;
  /** Lab only: the events are parsed samples, not this week's. */
  readonly sampleNote?: string;
  /** No stored events at all yet (the job hasn't run). */
  readonly notLoaded?: boolean;
}

const fmtRange = (from: string, to: string) => {
  const f = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${f(from)} – ${f(to)}`;
};

export function EventCalendar({ week, sessions, zoneLabel, sampleNote, notLoaded }: EventCalendarProps) {
  const sessionLabel = (id: string | null) => sessions.find((s) => s.id === id)?.label ?? "blocked";
  return (
    <section aria-labelledby="event-calendar" className="card-surface flex flex-col gap-4 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="event-calendar" className="type-card-title">
          Event calendar
        </h2>
        {sampleNote ? <span className="type-micro rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">Sample</span> : null}
      </div>
      <p className="type-label text-muted-foreground tabular-nums">
        {fmtRange(week.from, week.to)} · {zoneLabel} · releases your news rules cover
      </p>
      {sampleNote ? <p className="type-label text-muted-foreground">{sampleNote}</p> : null}
      {notLoaded ? (
        <p className="type-label text-muted-foreground">The calendar hasn&apos;t been loaded yet. It refreshes once a day from the official schedules.</p>
      ) : week.events.length ? (
        <ul className="flex flex-col divide-y divide-border">
          {week.events.map((e) => (
            <li key={e.key} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 text-sm font-medium">
                  {e.names.join(" · ")}
                  {e.currency !== "USD" ? <span className="type-label ml-1.5 text-muted-foreground">{e.currency}</span> : null}
                </p>
                <p className={cn("type-label shrink-0 tabular-nums", e.today ? "text-foreground" : "text-muted-foreground")}>
                  {e.today ? "Today" : e.dayLabel} · {e.time}
                  {e.usualTime ? <span className="ml-1 text-muted-foreground">(usual time)</span> : null}
                </p>
              </div>
              <Restriction event={e} sessionLabel={sessionLabel} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-label text-muted-foreground">No releases your news rules cover this week.</p>
      )}
      <p className="type-label text-muted-foreground">
        {week.unruled > 0 ? `${week.unruled} other ${week.unruled === 1 ? "release" : "releases"} this week with no rule of yours. ` : ""}
        From BLS, BEA, Census, the Fed Board, the Bank of Canada, the ECB and Statistics Canada. Euro-area CPI and jobs have no source yet.
      </p>
    </section>
  );
}
