import { CALENDAR_PARSERS, CALENDAR_SOURCES, dedupeEvents, type CalendarSourceId, type SkippedItem, type SourceEvent } from "@chartemis/core";

/**
 * The daily economic-calendar run (Phase 4D-ii), with its I/O passed in so it is tested without a
 * network or a database. Each source is fetched, parsed and written on its own: one failing source
 * never stops the others, and a source that parses to nothing keeps its stored rows (0023 refuses an
 * empty list too).
 */

/** Events older than this aren't sent (history before the first run isn't needed). */
const KEEP_PAST_DAYS = 35;

export interface SourceReport {
  readonly source: CalendarSourceId;
  readonly ok: boolean;
  /** Events parsed and sent. */
  readonly events: number;
  /** Events now stored for the source from now on, as the database counted them. */
  readonly stored: number | null;
  readonly skipped: readonly SkippedItem[];
  readonly error: string | null;
}

export interface CalendarJobDeps {
  /** Every document the source needs (Census serves one page per year), as text. Throws on failure. */
  readonly fetchSource: (source: CalendarSourceId, now: Date) => Promise<readonly string[]>;
  /** Replaces the source's future events; resolves to the stored count. Throws on refusal. */
  readonly write: (source: CalendarSourceId, events: readonly SourceEvent[]) => Promise<number>;
  readonly now: Date;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);

export async function runCalendarJob(deps: CalendarJobDeps): Promise<readonly SourceReport[]> {
  const cutoff = deps.now.getTime() - KEEP_PAST_DAYS * 86_400_000;
  return Promise.all(
    CALENDAR_SOURCES.map(async ({ id }): Promise<SourceReport> => {
      let skipped: SkippedItem[] = [];
      let sent = 0;
      try {
        const docs = await deps.fetchSource(id, deps.now);
        const parsed = docs.map((d) => CALENDAR_PARSERS[id](d));
        skipped = parsed.flatMap((p) => p.skipped);
        const events = dedupeEvents(parsed.flatMap((p) => p.events)).filter((e) => e.at.getTime() >= cutoff);
        sent = events.length;
        if (!events.some((e) => e.at.getTime() >= deps.now.getTime())) {
          return { source: id, ok: false, events: sent, stored: null, skipped, error: "No upcoming events parsed; stored rows kept (the source may have changed format)." };
        }
        const stored = await deps.write(id, events);
        return { source: id, ok: true, events: sent, stored, skipped, error: null };
      } catch (e) {
        return { source: id, ok: false, events: sent, stored: null, skipped, error: message(e) };
      }
    }),
  );
}
