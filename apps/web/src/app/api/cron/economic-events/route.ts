import { isCronAuthorised } from "@/lib/auth/cron";
import { runCalendarJob } from "@/lib/calendar/job";
import { fetchSource } from "@/lib/calendar/sources";
import { calendarWriter } from "@/lib/calendar/writer";

/**
 * Vercel Cron, daily (vercel.json): refreshes the shared economic calendar from the official
 * schedules (Phase 4D-ii). Vercel sends `Authorization: Bearer <CRON_SECRET>`; anything else is 401.
 * Answers 200 when every source refreshed, 502 with the per-source report otherwise, so a source
 * that breaks shows in Vercel's cron log. Nothing here is cached.
 */
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!isCronAuthorised(request.headers.get("authorization"))) {
    return Response.json({ error: "Unauthorised" }, { status: 401, headers: NO_STORE });
  }
  const dbUrl = process.env.CALENDAR_DB_URL;
  if (!dbUrl) return Response.json({ error: "Database not configured" }, { status: 500, headers: NO_STORE });

  const contact = process.env.CALENDAR_CONTACT_EMAIL;
  let writer: ReturnType<typeof calendarWriter> | undefined;
  try {
    try {
      writer = calendarWriter(dbUrl);
    } catch {
      // The URL holds the writer's password: never log or return the parser's message.
      console.error(JSON.stringify({ job: "economic-events", error: "CALENDAR_DB_URL could not be read" }));
      return Response.json({ error: "Database not configured" }, { status: 500, headers: NO_STORE });
    }
    const w = writer;
    const now = new Date();
    const report = await runCalendarJob({
      now,
      fetchSource: (s, at) => fetchSource(s, at, contact),
      write: (s, events) => w.write(s, events),
      logError: (source, e) => console.error(JSON.stringify({ job: "economic-events", source, error: e instanceof Error ? `${e.name}: ${e.message}` : String(e) })),
    });
    const summary = report.map(({ source, ok, events, stored, skipped, error }) => ({ source, ok, events, stored, skipped: skipped.length, error }));
    console.log(JSON.stringify({ job: "economic-events", at: now.toISOString(), summary }));
    return Response.json({ at: now.toISOString(), sources: summary }, { status: report.every((r) => r.ok) ? 200 : 502, headers: NO_STORE });
  } finally {
    await writer?.end();
  }
}
