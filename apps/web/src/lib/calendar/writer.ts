import "server-only";
import postgres from "postgres";
import type { CalendarSourceId, SourceEvent } from "@chartemis/core";

/**
 * The job's only database access: as calendar_writer (0023), which can run replace_economic_events
 * and nothing else. CALENDAR_DB_URL is that role's connection string through Supabase's pooler
 * (transaction mode, so no prepared statements). One connection per run, closed after. Each write is
 * its own transaction with an 8 s statement timeout (`set local` works in transaction mode).
 */
export function calendarWriter(url: string) {
  const sql = postgres(url, { max: 1, prepare: false, idle_timeout: 5, connect_timeout: 10 });
  return {
    async write(source: CalendarSourceId, events: readonly SourceEvent[]): Promise<number> {
      const payload = events.map((e) => ({ source_id: e.sourceId, title: e.title, currency: e.currency, at: e.at.toISOString(), time_basis: e.timeBasis }));
      return sql.begin(async (tx) => {
        await tx`set local statement_timeout = '8s'`;
        const rows = await tx<{ n: number }[]>`select public.replace_economic_events(${source}, ${tx.json(payload)}) as n`;
        return Number(rows[0]?.n ?? 0);
      });
    },
    end: () => sql.end({ timeout: 5 }),
  };
}
