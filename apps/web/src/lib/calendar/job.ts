import { CALENDAR_PARSERS, CALENDAR_SOURCES, dedupeEvents, type CalendarSourceId, type SkippedItem, type SourceEvent } from "@chartemis/core";

/**
 * The daily economic-calendar run (Phase 4D-ii), with its I/O passed in so it is tested without a
 * network or a database. Each source is fetched, parsed and written on its own: one failing source
 * never stops the others, and a source that parses to nothing keeps its stored rows (0023 refuses an
 * empty list too). The whole run has one deadline, so it reports before Vercel stops the function.
 */

/** Events older than this aren't sent (history before the first run isn't needed). */
const KEEP_PAST_DAYS = 35;
/** Under the route's 60 s maxDuration. */
export const JOB_DEADLINE_MS = 50_000;

/** An error whose message is safe to return and log (no addresses, credentials or document text). */
export class SourceError extends Error {}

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
  readonly deadlineMs?: number;
  /** Where the full detail of an unexpected error goes (server logs). */
  readonly logError?: (source: CalendarSourceId, error: unknown) => void;
}

/**
 * The message a report may carry. Our own source errors and 0023's refusals (invalid input 22023,
 * constraint 23xxx: messages written by us) pass; anything else, such as a network error naming the
 * pooler's address, becomes a fixed phrase and its detail goes to the logs only.
 */
export function safeMessage(e: unknown): string {
  if (e instanceof SourceError) return e.message.slice(0, 300);
  const pg = e as { name?: string; code?: string; message?: string };
  if (pg?.name === "PostgresError" && typeof pg.code === "string") {
    return pg.code === "22023" || pg.code.startsWith("23") ? String(pg.message).slice(0, 300) : `Database error ${pg.code}`;
  }
  return "Failed; see the server logs.";
}

export async function runCalendarJob(deps: CalendarJobDeps): Promise<readonly SourceReport[]> {
  const cutoff = deps.now.getTime() - KEEP_PAST_DAYS * 86_400_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), deps.deadlineMs ?? JOB_DEADLINE_MS);
  });

  const runOne = async (id: CalendarSourceId, progress: { sent: number; skipped: SkippedItem[] }): Promise<SourceReport> => {
    try {
      const docs = await deps.fetchSource(id, deps.now);
      const parsed = docs.map((d) => CALENDAR_PARSERS[id](d));
      progress.skipped = parsed.flatMap((p) => p.skipped);
      const events = dedupeEvents(parsed.flatMap((p) => p.events)).filter((e) => e.at.getTime() >= cutoff);
      progress.sent = events.length;
      const upcoming = events.some((e) => e.at.getTime() >= deps.now.getTime());
      // StatCan's page covers only two weeks and only its CPI and jobs are kept, so a fortnight without
      // either is normal once the page itself was read (rules audit M2). Nothing to write.
      if (id === "statcan" && !upcoming && !progress.skipped.some((s) => /heading|range/i.test(s.reason))) {
        return { source: id, ok: true, events: progress.sent, stored: null, skipped: progress.skipped, error: null };
      }
      if (!upcoming) {
        return { source: id, ok: false, events: progress.sent, stored: null, skipped: progress.skipped, error: "No upcoming events parsed; stored rows kept (the source may have changed format)." };
      }
      const stored = await deps.write(id, events);
      return { source: id, ok: true, events: progress.sent, stored, skipped: progress.skipped, error: null };
    } catch (e) {
      if (!(e instanceof SourceError)) deps.logError?.(id, e);
      return { source: id, ok: false, events: progress.sent, stored: null, skipped: progress.skipped, error: safeMessage(e) };
    }
  };

  try {
    return await Promise.all(
      CALENDAR_SOURCES.map(async ({ id }): Promise<SourceReport> => {
        const progress = { sent: 0, skipped: [] as SkippedItem[] };
        const result = await Promise.race([runOne(id, progress), deadline]);
        return result === "timeout"
          ? { source: id, ok: false, events: progress.sent, stored: null, skipped: progress.skipped, error: "Timed out before finishing; stored rows kept." }
          : result;
      }),
    );
  } finally {
    clearTimeout(timer);
  }
}
