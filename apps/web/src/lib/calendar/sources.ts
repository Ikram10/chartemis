import "server-only";
import type { CalendarSourceId } from "@chartemis/core";
import { SourceError } from "./job";

/**
 * Where each official schedule is served (checked 28 Nov 2026; docs/research/price-and-calendar-sources.md).
 * BLS's usage policy refuses automated requests without contact details in the User-Agent, so every
 * request names the job and the contact address from CALENDAR_CONTACT_EMAIL (set in Vercel only).
 * Redirects are refused (the User-Agent carries the contact address, and the hosts are fixed), and a
 * response over 5 MB is refused.
 */
export function sourceUrls(source: CalendarSourceId, now: Date): readonly string[] {
  const year = now.getUTCFullYear();
  switch (source) {
    case "bls":
      return ["https://www.bls.gov/schedule/news_release/bls.ics"];
    case "bea":
      return ["https://www.bea.gov/news/schedule/ics/online-calendar-subscription.ics"];
    case "census":
      // One list per year; next year's appears late in the year.
      return [`https://www.census.gov/economic-indicators/calendar-listview-${year}.html`, `https://www.census.gov/economic-indicators/calendar-listview-${year + 1}.html`];
    case "fed":
      return ["https://www.federalreserve.gov/json/calendar.json"];
    case "boc":
      return ["https://www.bankofcanada.ca/?feed=ical&content_type=upcoming-events"];
    case "ecb":
      return ["https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html"];
    case "statcan":
      return ["https://www150.statcan.gc.ca/n1/dai-quo/cal2-eng.htm"];
  }
}

/** Census's next-year list may not exist yet; every other URL is required. */
const optional = (source: CalendarSourceId, index: number) => source === "census" && index === 1;

const TIMEOUT_MS = 15_000;
const MAX_BYTES = 5_000_000;

export function userAgent(contact: string | undefined): string {
  return contact ? `Chartemis economic calendar job (${contact})` : "Chartemis economic calendar job";
}

export async function fetchSource(source: CalendarSourceId, now: Date, contact: string | undefined): Promise<readonly string[]> {
  if (source === "bls" && !contact) throw new SourceError("CALENDAR_CONTACT_EMAIL is not set; BLS refuses requests without contact details.");
  const urls = sourceUrls(source, now);
  const docs = await Promise.all(
    urls.map(async (url, i) => {
      const host = new URL(url).host;
      let res: Response;
      try {
        res = await fetch(url, { headers: { "User-Agent": userAgent(contact), Accept: "*/*" }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store", redirect: "manual" });
      } catch (e) {
        throw new SourceError(e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError") ? `${host} timed out` : `${host} could not be reached`);
      }
      if (res.status >= 300 && res.status < 400) throw new SourceError(`${host} redirected (${res.status}); the source may have moved`);
      if (!res.ok) {
        if (optional(source, i) && res.status === 404) return null;
        throw new SourceError(`${host} answered ${res.status}`);
      }
      if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new SourceError(`${host} sent more than 5 MB`);
      const text = await res.text();
      if (text.length > MAX_BYTES) throw new SourceError(`${host} sent more than 5 MB`);
      return text;
    }),
  );
  return docs.filter((d): d is string => d !== null);
}
