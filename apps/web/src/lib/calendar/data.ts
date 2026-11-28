import "server-only";
import { dateKeyIn, type TradingSettings } from "@chartemis/core";
import { createClient } from "@/lib/supabase/server";
import { dayBounds, tradingWeek, weekCalendar, type StoredEvent, type WeekCalendar } from "./events";

export type WeekCalendarResult =
  | { readonly status: "ok"; readonly week: WeekCalendar }
  /** No events stored at all: the daily job hasn't run on this project yet. */
  | { readonly status: "not-loaded"; readonly week: WeekCalendar }
  | { readonly status: "error" };

/** This week's releases (economic_events, shared; signed-in read) under the user's news rules. */
export async function loadWeekCalendar(settings: TradingSettings, now: Date): Promise<WeekCalendarResult> {
  const { from, to } = tradingWeek(dateKeyIn(now, settings.timeZone));
  const { start, end } = dayBounds(from, to, settings.timeZone);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("economic_events")
    .select("title, currency, at, time_basis")
    .gte("at", start.toISOString())
    .lt("at", end.toISOString())
    .order("at")
    .limit(1000);
  if (error) return { status: "error" };
  const stored: StoredEvent[] = (data ?? []).map((r) => ({ title: r.title, currency: r.currency, at: new Date(r.at), timeBasis: r.time_basis === "usual" ? "usual" : "published" }));
  const week = weekCalendar(stored, settings, now);
  if (stored.length) return { status: "ok", week };
  const { count, error: countError } = await supabase.from("economic_events").select("id", { count: "exact", head: true }).gte("at", start.toISOString());
  if (countError) return { status: "error" };
  return { status: count ? "ok" : "not-loaded", week };
}
