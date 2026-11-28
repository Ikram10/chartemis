import type { CalendarItem } from "../time/news";
import { clockIn, dateKeyIn } from "../time/zones";
import type { SourceEvent } from "./types";

export * from "./types";
export * from "./ics";
export * from "./sources";

/** A stored or parsed event, as the news rules read it: a line item on the user's clock. */
export function toCalendarItem(e: Pick<SourceEvent, "currency" | "title" | "at">, timeZone: string): CalendarItem {
  return { currency: e.currency, date: dateKeyIn(e.at, timeZone), time: clockIn(e.at, timeZone), name: e.title };
}

/** One event per source and id and instant (a file may list a release twice), sorted by time. */
export function dedupeEvents(events: readonly SourceEvent[]): SourceEvent[] {
  const seen = new Map<string, SourceEvent>();
  for (const e of events) seen.set(`${e.source}|${e.sourceId}|${e.at.toISOString()}`, e);
  return [...seen.values()].sort((a, b) => a.at.getTime() - b.at.getTime() || a.title.localeCompare(b.title));
}
