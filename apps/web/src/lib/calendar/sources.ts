import "server-only";
import type { CalendarSourceId } from "@chartemis/core";

/**
 * Where each official schedule is served (checked 28 Nov 2026; docs/research/price-and-calendar-sources.md).
 * BLS's usage policy refuses automated requests without contact details in the User-Agent, so every
 * request names the job and the contact address from CALENDAR_CONTACT_EMAIL (set in Vercel only).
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

export function userAgent(contact: string | undefined): string {
  return contact ? `Chartemis economic calendar job (${contact})` : "Chartemis economic calendar job";
}

export async function fetchSource(source: CalendarSourceId, now: Date, contact: string | undefined): Promise<readonly string[]> {
  if (source === "bls" && !contact) throw new Error("CALENDAR_CONTACT_EMAIL is not set; BLS refuses requests without contact details.");
  const urls = sourceUrls(source, now);
  const docs = await Promise.all(
    urls.map(async (url, i) => {
      const res = await fetch(url, { headers: { "User-Agent": userAgent(contact), Accept: "*/*" }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
      if (!res.ok) {
        if (optional(source, i) && res.status === 404) return null;
        throw new Error(`${new URL(url).host} answered ${res.status}`);
      }
      return res.text();
    }),
  );
  return docs.filter((d): d is string => d !== null);
}
