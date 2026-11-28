import { timingSafeEqual } from "node:crypto";
import { runCalendarJob } from "@/lib/calendar/job";
import { fetchSource } from "@/lib/calendar/sources";
import { calendarWriter } from "@/lib/calendar/writer";

/**
 * Vercel Cron, daily (vercel.json): refreshes the shared economic calendar from the official
 * schedules (Phase 4D-ii). Vercel sends `Authorization: Bearer <CRON_SECRET>`; anything else is 401.
 * Answers 200 when every source refreshed, 502 with the per-source report otherwise, so a source
 * that breaks shows in Vercel's cron log.
 */
export const maxDuration = 60;

function authorised(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !header) return false;
  const given = Buffer.from(header);
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request) {
  if (!authorised(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "Unauthorised" }, { status: 401 });
  }
  const dbUrl = process.env.CALENDAR_DB_URL;
  if (!dbUrl) return Response.json({ error: "CALENDAR_DB_URL is not set" }, { status: 500 });

  const contact = process.env.CALENDAR_CONTACT_EMAIL;
  const writer = calendarWriter(dbUrl);
  try {
    const now = new Date();
    const report = await runCalendarJob({ now, fetchSource: (s, at) => fetchSource(s, at, contact), write: writer.write });
    const summary = report.map(({ source, ok, events, stored, skipped, error }) => ({ source, ok, events, stored, skipped: skipped.length, error }));
    console.log(JSON.stringify({ job: "economic-events", at: now.toISOString(), summary }));
    return Response.json({ at: now.toISOString(), sources: summary }, { status: report.every((r) => r.ok) ? 200 : 502 });
  } finally {
    await writer.end();
  }
}
