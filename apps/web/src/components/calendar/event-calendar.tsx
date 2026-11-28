import { Ban, Clock, Info } from "lucide-react";
import type { CalendarRow, WeekCalendar } from "@/lib/calendar/events";
import { cn } from "@/lib/utils";

/**
 * This week's economic calendar with your news rules applied (Phase 4D-ii; design-direction §2.6).
 * The calendar's own impact label is never shown: only your rules decide. Decided 28 Nov 2026:
 * - Q37: a blocking release outside every session of yours blocks nothing; it is shown as information.
 * - Q38: open positions are closed by the cancel time.
 * - Q116: the cancel lead time applies to the ± N min windows too.
 * Releases are grouped by day; one name per release, the same as on the Dashboard's Today card.
 */

const OCHRE_CHIP =
  "type-label inline-flex items-center gap-1.5 rounded-sm bg-[color-mix(in_srgb,var(--color-ochre)_var(--tint-strength),transparent)] px-2 py-1 text-ochre tabular-nums";
const NOTE = "type-label text-muted-foreground tabular-nums";

function Restriction({ row, sessionLabel }: { row: CalendarRow; sessionLabel: (id: string | null) => string }) {
  const r = row.restriction;
  if (r.kind === "session-blocked") {
    // Q37: outside every session the release blocks nothing, so it asks nothing of you either (rules audit D3).
    if (r.session === null) {
      return (
        <span className="type-label inline-flex items-center gap-1.5 text-moonlight">
          <Info aria-hidden strokeWidth={2} className="size-3.5" /> Outside your sessions: no session to block
        </span>
      );
    }
    const by = r.cancelPendingAt ?? row.times[0];
    return (
      <span className="flex flex-col items-start gap-1">
        <span className={OCHRE_CHIP}>
          <Ban aria-hidden strokeWidth={2} className="size-3.5" />
          No trading the {sessionLabel(r.session)} session
        </span>
        <span className={NOTE}>{r.cancelPendingAt ? `Cancel pending limits and close open positions by ${by}` : `Close open positions by ${by}`}</span>
      </span>
    );
  }
  if (r.kind === "no-entries") {
    return (
      <span className="flex flex-col items-start gap-1">
        <span className={OCHRE_CHIP}>
          <Clock aria-hidden strokeWidth={2} className="size-3.5" /> No new entries {r.from}–{r.to}
        </span>
        {r.cancelPendingAt ? <span className={NOTE}>Cancel pending limits by {r.cancelPendingAt}</span> : null}
      </span>
    );
  }
  if (r.kind === "warning") {
    return (
      <span className="type-label inline-flex items-center gap-1.5 text-moonlight">
        <Info aria-hidden strokeWidth={2} className="size-3.5" /> Warning only, not a rule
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
  /** Lab only: the events are a sample week. */
  readonly sampleNote?: string;
  /** No stored events at all yet (the job hasn't run). */
  readonly notLoaded?: boolean;
  /** Releases a rule of yours names but no source covers yet, e.g. "Euro-area CPI and jobs". */
  readonly uncovered?: string | null;
}

const fmtRange = (from: string, to: string) => {
  const f = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${f(from)} – ${f(to)}`;
};

export function EventCalendar({ week, sessions, zoneLabel, sampleNote, notLoaded, uncovered }: EventCalendarProps) {
  const sessionLabel = (id: string | null) => sessions.find((s) => s.id === id)?.label ?? "blocked";
  return (
    <section aria-labelledby="event-calendar" className="card-surface flex flex-col gap-4 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="event-calendar" className="type-card-title">
          Event calendar
        </h2>
        {sampleNote ? <span className="type-micro rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">Sample</span> : null}
      </div>
      <p className={NOTE}>
        {fmtRange(week.from, week.to)} · {zoneLabel} · releases your news rules cover
      </p>
      {sampleNote ? <p className="type-label text-muted-foreground">{sampleNote}</p> : null}
      {notLoaded ? (
        <p className="type-label text-muted-foreground">The calendar hasn&apos;t been loaded yet. It refreshes once a day from the official schedules.</p>
      ) : week.days.length ? (
        <div className="flex flex-col gap-5">
          {week.days.map((day) => (
            <section key={day.date} aria-label={day.today ? `Today, ${day.label}` : day.label} className="flex flex-col gap-3">
              <h3 className={cn("type-label inline-flex items-center gap-1.5", day.today ? "font-medium text-foreground" : "text-muted-foreground")}>
                {day.today ? <span aria-hidden className="size-1.5 rounded-full bg-moonlight" /> : null}
                {day.today ? `Today · ${day.label}` : day.label}
              </h3>
              <ul className="flex flex-col divide-y divide-border">
                {day.rows.map((row) => (
                  <li key={row.key} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="min-w-0 text-sm font-medium">
                        {row.name}
                        {row.currency !== "USD" ? <span className="type-label ml-1.5 text-muted-foreground">{row.currency}</span> : null}
                      </p>
                      <p className="type-label shrink-0 text-muted-foreground tabular-nums">
                        {row.times.join(", ")}
                        {row.usualTime ? " (usual time)" : null}
                      </p>
                    </div>
                    <p className="type-label text-muted-foreground">{row.details.join(" · ")}</p>
                    <Restriction row={row} sessionLabel={sessionLabel} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <p className="type-label text-muted-foreground">No releases your news rules cover this week.</p>
      )}
      <p className="type-label text-muted-foreground">
        {week.unruled > 0 ? `${week.unruled} other ${week.unruled === 1 ? "release" : "releases"} this week with no rule of yours, from ` : "From "}
        the official release schedules.
        {uncovered ? ` ${uncovered}: no schedule source yet.` : ""}
      </p>
    </section>
  );
}

/** The releases a user's news rules name that no source covers yet (Eurostat, decided 28 Nov 2026). */
export function uncoveredReleases(releaseKeys: readonly string[]): string | null {
  const keys = new Set(releaseKeys);
  const parts = [keys.has("eu-ca-cpi") ? "CPI" : null, keys.has("eu-ca-jobs") ? "jobs" : null].filter(Boolean);
  return parts.length ? `Euro-area ${parts.join(" and ")}` : null;
}
