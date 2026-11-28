import { zonedWallTimeToUtc } from "../time/zones";
import { parseIcs } from "./ics";
import type { CalendarSourceId, ParseResult, SkippedItem, SourceEvent } from "./types";

/**
 * One parser per official schedule. Each takes the file the source serves and returns events whose
 * titles the news catalogue's patterns can match. Titles are rewritten only where the source's own
 * name would miss the rule it belongs to; the source's name is kept in brackets.
 *
 * - BLS (ICS): CPI, the Employment Situation (NFP). Needs a contact User-Agent (BLS usage policy).
 * - BEA (ICS): Personal Income and Outlays (PCE). GDP stays GDP, never PCE.
 * - Census (HTML list view, one page per year): Advance Monthly Sales for Retail and Food Services.
 * - Fed Board (calendar JSON): the FOMC statement, press conference, minutes, Board speeches and testimony.
 *   Regional Fed presidents' speeches are not on it (partial coverage, decided 28 Nov 2026).
 * - Bank of Canada (ICS): interest rate announcements only.
 * - ECB (HTML): monetary policy meetings, at the ECB's standing 14:15 Frankfurt decision time.
 * - Statistics Canada (HTML, the next two weeks): CPI and the Labour Force Survey, at The Daily's 08:30 Eastern.
 * Eurostat has no readable feed, so euro-area CPI and jobs have no source yet (Ikram, 28 Nov 2026).
 *
 * The bracketed words added to a title ("(PCE)", "(employment change, unemployment rate)", "CPI
 * (Consumer Price Index)", "Non-farm payrolls (…)", "Retail Sales (…)") are labels written so the
 * catalogue's patterns find the release. They are not rules and add nothing the source doesn't say.
 */

export interface CalendarSource {
  readonly id: CalendarSourceId;
  readonly label: string;
  readonly currency: string;
  readonly format: "ics" | "html" | "json";
}

export const CALENDAR_SOURCES: readonly CalendarSource[] = [
  { id: "bls", label: "U.S. Bureau of Labor Statistics", currency: "USD", format: "ics" },
  { id: "bea", label: "U.S. Bureau of Economic Analysis", currency: "USD", format: "ics" },
  { id: "census", label: "U.S. Census Bureau", currency: "USD", format: "html" },
  { id: "fed", label: "Federal Reserve Board", currency: "USD", format: "json" },
  { id: "boc", label: "Bank of Canada", currency: "CAD", format: "ics" },
  { id: "ecb", label: "European Central Bank", currency: "EUR", format: "html" },
  { id: "statcan", label: "Statistics Canada", currency: "CAD", format: "html" },
];

const NY = "America/New_York";
const TORONTO = "America/Toronto";
const FRANKFURT = "Europe/Berlin";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const monthNumber = (name: string): number | null => {
  const i = MONTHS.indexOf(name.trim().toLowerCase());
  return i < 0 ? null : i + 1;
};

/** Undo the HTML entities these pages use, and squeeze whitespace. */
export function htmlText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const event = (source: CalendarSourceId, sourceId: string, title: string, currency: string, at: Date, timeBasis: SourceEvent["timeBasis"] = "published"): SourceEvent => ({
  source,
  // economic_events caps both at 500 characters (0023).
  sourceId: sourceId.slice(0, 500),
  title: title.slice(0, 500),
  currency,
  at,
  timeBasis,
});

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

// ---------------------------------------------------------------------------------------------- BLS

/**
 * BLS's name for the jobs report, which the NFP rule reads as non-farm payrolls. "The Employment
 * Situation" counts too; "Employment Situation of Veterans" (an annual report) does not (rules audit D4).
 */
const blsTitle = (summary: string) => (/^(the\s+)?employment situation\b(?!\s+of\b)/i.test(summary) ? `Non-farm payrolls (${summary})` : summary);

export function parseBls(ics: string): ParseResult {
  return fromIcs("bls", "USD", ics, (e) => ({ keep: true, title: blsTitle(e.summary) }));
}

// ---------------------------------------------------------------------------------------------- BEA

/** Personal Income and Outlays carries the monthly PCE price index; GDP's quarterly PCE is not PCE. */
const beaTitle = (summary: string) => (/^personal income and outlays\b/i.test(summary) ? `${summary} (PCE)` : summary);

export function parseBea(ics: string): ParseResult {
  return fromIcs("bea", "USD", ics, (e) => ({ keep: true, title: beaTitle(e.summary) }));
}

// ---------------------------------------------------------------------------------------------- BoC

export function parseBoc(ics: string): ParseResult {
  return fromIcs("boc", "CAD", ics, (e) =>
    /^interest rate announcement\b/i.test(e.summary) ? { keep: true, title: `BoC interest rate decision (${e.summary})` } : { keep: false, title: e.summary },
  );
}

function fromIcs(
  source: CalendarSourceId,
  currency: string,
  ics: string,
  pick: (e: { summary: string }) => { keep: boolean; title: string },
): ParseResult {
  const events: SourceEvent[] = [];
  const skipped: SkippedItem[] = [];
  for (const e of parseIcs(ics)) {
    const { keep, title } = pick(e);
    if (!keep) continue;
    if (!e.summary) skipped.push({ reason: "no title", text: e.uid ?? "" });
    else if (!e.at) skipped.push({ reason: e.problem ?? "no time", text: e.summary });
    else events.push(event(source, e.uid ?? `${e.summary}|${isoDay(e.at)}`, title, currency, e.at));
  }
  return { events, skipped };
}

// ------------------------------------------------------------------------------------------- Census

/** "Advance Monthly Sales for Retail and Food Services" is the Retail Sales release. */
const censusTitle = (name: string) => (/^advance monthly sales for retail and food services\b/i.test(name) ? `Retail Sales (${name})` : name);

/** Census's list view: one row per release, its key "YYYYMMDDHHMM" in Eastern time. */
export function parseCensus(html: string): ParseResult {
  const events: SourceEvent[] = [];
  const skipped: SkippedItem[] = [];
  for (const row of html.split(/<tr\b/i).slice(1)) {
    const cells = [...row.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
    const keyCell = cells.find((c) => /sorttable_customkey="\d+"/.test(c[1]!));
    if (!keyCell) continue;
    const name = htmlText(cells[0]?.[2] ?? "");
    const key = /sorttable_customkey="(\d{12})"/.exec(keyCell[1]!)?.[1];
    if (!name) continue;
    if (!key) {
      skipped.push({ reason: "no release time", text: name });
      continue;
    }
    const [y, mo, d, h, mi] = [key.slice(0, 4), key.slice(4, 6), key.slice(6, 8), key.slice(8, 10), key.slice(10, 12)].map(Number) as [number, number, number, number, number];
    const at = zonedWallTimeToUtc(y, mo, d, h, mi, NY);
    events.push(event("census", `${name}|${key.slice(0, 8)}`, censusTitle(name), "USD", at));
  }
  return { events, skipped };
}

// ---------------------------------------------------------------------------------------------- Fed

interface FedCalendarEvent {
  readonly title?: string;
  readonly type?: string;
  readonly time?: string;
  readonly month?: string;
  readonly days?: string;
}

/** "2:00 p.m.", "10:00 a.m.", "noon" → hours and minutes; null when there is no time. */
export function parseClock12(text: string | undefined): { hour: number; minute: number } | null {
  const t = (text ?? "").trim().toLowerCase();
  if (t === "noon") return { hour: 12, minute: 0 };
  const m = /^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?$/.exec(t);
  if (!m) return null;
  const h = Number(m[1]);
  const minute = Number(m[2] ?? 0);
  if (h < 1 || h > 12 || minute > 59) return null;
  return { hour: (h % 12) + (m[3] === "p" ? 12 : 0), minute };
}

/** The FOMC and Board speakers' lines, named so the FOMC, minutes and speech rules find them. */
function fedTitle(e: FedCalendarEvent): string | null {
  const title = (e.title ?? "").trim().replace(/\s+/g, " ");
  if (e.type === "FOMC") {
    if (/^fomc meeting$/i.test(title)) return "FOMC statement and federal funds rate decision";
    if (/^fomc press conference$/i.test(title)) return "FOMC press conference";
    if (/^fomc minutes$/i.test(title)) return "FOMC minutes";
    return null;
  }
  if (e.type === "Speeches" || e.type === "Testimony") {
    const who = title.includes(" - ") ? title.slice(title.indexOf(" - ") + 3).trim() : title;
    return `Fed ${e.type === "Testimony" ? "testimony" : "speech"}: ${who}`;
  }
  return null;
}

/** The Fed Board's calendar JSON (Eastern times). Statistical releases and other items are left out. */
export function parseFed(json: string): ParseResult {
  const events: SourceEvent[] = [];
  const skipped: SkippedItem[] = [];
  let list: readonly FedCalendarEvent[];
  try {
    const parsed = JSON.parse(json.replace(/^﻿/, "")) as { events?: unknown };
    if (!Array.isArray(parsed.events)) return { events, skipped: [{ reason: "no events list", text: "" }] };
    list = parsed.events as FedCalendarEvent[];
  } catch {
    return { events, skipped: [{ reason: "not JSON", text: "" }] };
  }
  for (const e of list) {
    const title = fedTitle(e);
    if (!title) continue;
    const month = /^(\d{4})-(\d{2})$/.exec(e.month ?? "");
    // A single day only: a range ("31-1") could cross a month, which "month" can't say (rules audit M1).
    const day = /^\s*(\d{1,2})\s*$/.exec(e.days ?? "")?.[1];
    const clock = parseClock12(e.time);
    if (!month || !day || !clock) {
      skipped.push({ reason: !clock ? "no time" : "no date", text: `${e.title ?? ""} ${e.month ?? ""}-${e.days ?? ""} ${e.time ?? ""}`.trim() });
      continue;
    }
    const at = zonedWallTimeToUtc(Number(month[1]), Number(month[2]), Number(day), clock.hour, clock.minute, NY);
    events.push(event("fed", `${title}|${isoDay(at)}`, title, "USD", at));
  }
  return { events, skipped };
}

// ---------------------------------------------------------------------------------------------- ECB

/** The ECB publishes its monetary policy decisions at 14:15 Frankfurt time. */
export const ECB_DECISION_TIME = { hour: 14, minute: 15 } as const;

/** The Governing Council's meeting schedule: a decision on each monetary policy meeting's last day. */
export function parseEcb(html: string): ParseResult {
  const events: SourceEvent[] = [];
  const skipped: SkippedItem[] = [];
  for (const m of html.matchAll(/<dt>([\s\S]*?)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/gi)) {
    const text = htmlText(m[2]!);
    if (!/monetary policy meeting/i.test(text) || /non-monetary/i.test(text)) continue;
    if (/\(Day 1\)/i.test(text)) continue;
    const date = /(\d{2})\/(\d{2})\/(\d{4})/.exec(htmlText(m[1]!));
    if (!date) {
      skipped.push({ reason: "no date", text });
      continue;
    }
    const at = zonedWallTimeToUtc(Number(date[3]), Number(date[2]), Number(date[1]), ECB_DECISION_TIME.hour, ECB_DECISION_TIME.minute, FRANKFURT);
    events.push(event("ecb", `ecb-decision|${isoDay(at)}`, "ECB interest rate decision", "EUR", at, "usual"));
  }
  return { events, skipped };
}

// ------------------------------------------------------------------------------------------ StatCan

/** Statistics Canada publishes The Daily at 08:30 Eastern. */
export const STATCAN_RELEASE_TIME = { hour: 8, minute: 30 } as const;

function statcanTitle(name: string, period: string): string | null {
  if (/^consumer price index$/i.test(name)) return `CPI (Consumer Price Index), ${period}`;
  if (/^labour force survey$/i.test(name)) return `Labour Force Survey, ${period} (employment change, unemployment rate)`;
  return null;
}

/**
 * The upcoming releases page: a heading "Month D to Month D, YYYY" (the start may carry its own year),
 * then one heading per day with that day's releases. Only CPI and the Labour Force Survey are kept.
 */
export function parseStatcan(html: string): ParseResult {
  const events: SourceEvent[] = [];
  const skipped: SkippedItem[] = [];
  // The range heading is the h2 that reads "Month D[, YYYY] to Month D, YYYY"; the page's other h2s are
  // menus (rules audit D1: a looser match caught "Search and menus" and read nothing).
  const spanText =
    [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => htmlText(m[1]!)).find((t) => /^[A-Za-z]+\s+\d{1,2}(,\s*\d{4})?\s+to\s+[A-Za-z]+\s+\d{1,2},\s*\d{4}$/i.test(t)) ?? "";
  const end = /([A-Za-z]+)\s+\d{1,2},\s*(\d{4})\s*$/.exec(spanText);
  if (!end) return { events, skipped: [{ reason: "no date range heading", text: spanText }] };
  const endMonth = monthNumber(end[1]!);
  const endYear = Number(end[2]);
  if (!endMonth) return { events, skipped: [{ reason: "unreadable date range", text: spanText }] };

  for (const block of html.split(/<h3 class="hd1">/i).slice(1)) {
    const heading = htmlText(block.slice(0, block.indexOf("</h3>")));
    const day = /^([A-Za-z]+)\s+(\d{1,2})$/.exec(heading);
    const month = day ? monthNumber(day[1]!) : null;
    if (!day || !month) {
      skipped.push({ reason: "unreadable day heading", text: heading });
      continue;
    }
    // A day in a later month than the range's end belongs to the year before (a range across New Year).
    const year = month > endMonth ? endYear - 1 : endYear;
    for (const r of block.matchAll(/<div class="rtitle">([\s\S]*?)<\/div>/gi)) {
      const period = htmlText(/<span class="refper">([\s\S]*?)<\/span>/i.exec(r[1]!)?.[1] ?? "");
      const name = htmlText(r[1]!.replace(/<span class="refper">[\s\S]*?<\/span>/i, "")).replace(/,\s*$/, "");
      const title = statcanTitle(name, period);
      if (!title) continue;
      const at = zonedWallTimeToUtc(year, month, Number(day[2]), STATCAN_RELEASE_TIME.hour, STATCAN_RELEASE_TIME.minute, TORONTO);
      events.push(event("statcan", `${name}|${isoDay(at)}`, title, "CAD", at, "usual"));
    }
  }
  return { events, skipped };
}

/** The parser for each source. */
export const CALENDAR_PARSERS: Readonly<Record<CalendarSourceId, (text: string) => ParseResult>> = {
  bls: parseBls,
  bea: parseBea,
  census: parseCensus,
  fed: parseFed,
  boc: parseBoc,
  ecb: parseEcb,
  statcan: parseStatcan,
};
