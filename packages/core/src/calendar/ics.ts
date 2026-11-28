import { isValidTimeZone } from "../accounts/limits";
import { zonedWallTimeToUtc } from "../time/zones";

/**
 * A small iCalendar (RFC 5545) reader for release schedules: VEVENTs with SUMMARY, UID and a
 * DTSTART that is UTC ("…Z"), zoned (TZID=…) or floating (the calendar's own zone). All-day events
 * have no release time, so they come back with `at: null`.
 */

export interface IcsEvent {
  readonly uid: string | null;
  readonly summary: string;
  readonly description: string;
  /** Null for an all-day event or a start that can't be read; `problem` says which. */
  readonly at: Date | null;
  readonly problem: string | null;
}

/** Some feeds name a zone by an old alias. */
const ZONE_ALIASES: Readonly<Record<string, string>> = {
  "US-Eastern": "America/New_York",
  "US/Eastern": "America/New_York",
  "Eastern Standard Time": "America/New_York",
  "Canada/Eastern": "America/Toronto",
  "Europe/Frankfurt": "Europe/Berlin",
};

const zoneOf = (name: string | undefined): string | null => {
  if (!name) return null;
  const zone = ZONE_ALIASES[name] ?? name;
  return isValidTimeZone(zone) ? zone : null;
};

/** Undo RFC 5545 line folding: a line starting with a space or tab continues the one before. */
export function unfoldIcs(text: string): string[] {
  const out: string[] = [];
  for (const line of text.replace(/^﻿/, "").split(/\r?\n/)) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && out.length) out[out.length - 1] += line.slice(1);
    else out.push(line);
  }
  return out;
}

/** A TEXT value with its escapes undone. */
export const unescapeIcsText = (value: string): string =>
  value.replace(/\\([\\,;nN])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c)).trim();

interface Property {
  readonly name: string;
  readonly params: Readonly<Record<string, string>>;
  readonly value: string;
}

function property(line: string): Property | null {
  // The value starts at the first colon outside a quoted parameter.
  let quoted = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') quoted = !quoted;
    else if (c === ":" && !quoted) {
      colon = i;
      break;
    }
  }
  if (colon < 0) return null;
  const [name, ...rawParams] = line.slice(0, colon).split(";");
  const params: Record<string, string> = {};
  for (const p of rawParams) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name: name!.toUpperCase(), params, value: line.slice(colon + 1) };
}

function startOf(prop: Property, calendarZone: string | null): { at: Date | null; problem: string | null } {
  if (prop.params.VALUE === "DATE" || /^\d{8}$/.test(prop.value)) return { at: null, problem: "all-day event, no release time" };
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(prop.value);
  if (!m) return { at: null, problem: `unreadable start "${prop.value}"` };
  const [, y, mo, d, h, mi, s, z] = m;
  if (z) return { at: new Date(Date.UTC(+y!, +mo! - 1, +d!, +h!, +mi!, +s!)), problem: null };
  const named = prop.params.TZID;
  const zone = named ? zoneOf(named) : calendarZone;
  if (!zone) return { at: null, problem: named ? `unknown time zone "${named}"` : "start has no time zone" };
  return { at: new Date(zonedWallTimeToUtc(+y!, +mo!, +d!, +h!, +mi!, zone).getTime() + +s! * 1000), problem: null };
}

/** Every VEVENT in an iCalendar file. */
export function parseIcs(text: string): IcsEvent[] {
  const lines = unfoldIcs(text);
  let calendarZone: string | null = null;
  for (const line of lines) {
    const p = property(line);
    if (p && (p.name === "X-WR-TIMEZONE" || p.name === "TZID") && !calendarZone) calendarZone = zoneOf(p.value.trim());
    if (line === "BEGIN:VEVENT") break;
  }

  const events: IcsEvent[] = [];
  let current: Property[] | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") current = [];
    else if (line === "END:VEVENT" && current) {
      const get = (name: string) => current!.find((p) => p.name === name);
      const start = get("DTSTART");
      const { at, problem } = start ? startOf(start, calendarZone) : { at: null, problem: "no start" };
      events.push({
        uid: get("UID")?.value.trim() || null,
        summary: unescapeIcsText(get("SUMMARY")?.value ?? ""),
        description: unescapeIcsText(get("DESCRIPTION")?.value ?? ""),
        at,
        problem,
      });
      current = null;
    } else if (current) {
      const p = property(line);
      if (p) current.push(p);
    }
  }
  return events;
}
