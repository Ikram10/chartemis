import { dateKeyIn, groupReleases, newsRestriction, toCalendarItem, zonedWallTimeToUtc, type NewsRestriction, type TradingSettings } from "@chartemis/core";

/**
 * The week's economic calendar with your news rules applied (Phase 4D-ii), shared by the lab and
 * the app. Releases are grouped as the rules read them (one currency, date and time = one release,
 * risk_management §4). Only releases your rules touch are listed; the rest are counted.
 */

/** A stored event (economic_events) or a parsed sample. */
export interface StoredEvent {
  readonly title: string;
  readonly currency: string;
  readonly at: Date;
  readonly timeBasis: "published" | "usual";
}

export interface WeekEvent {
  readonly key: string;
  /** "YYYY-MM-DD" in your zone. */
  readonly date: string;
  /** "Wed 9 Dec" */
  readonly dayLabel: string;
  /** "HH:MM" in your zone. */
  readonly time: string;
  readonly currency: string;
  readonly names: readonly string[];
  readonly restriction: NewsRestriction;
  /** The source gives only the date; the time is its usual one. */
  readonly usualTime: boolean;
  readonly today: boolean;
}

export interface WeekCalendar {
  /** Mon–Fri of the week shown, "YYYY-MM-DD". */
  readonly from: string;
  readonly to: string;
  readonly events: readonly WeekEvent[];
  /** Releases that week with no rule of yours. */
  readonly unruled: number;
}

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Mon–Fri of today's week; on a weekend, the coming week. */
export function tradingWeek(today: string): { from: string; to: string } {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 Sun … 6 Sat
  const monday = dow === 0 ? addDays(today, 1) : dow === 6 ? addDays(today, 2) : addDays(today, 1 - dow);
  return { from: monday, to: addDays(monday, 4) };
}

/** The instants bounding a run of days in a zone: from the first day's midnight to the day after the last. */
export function dayBounds(from: string, to: string, timeZone: string): { start: Date; end: Date } {
  const at = (day: string) => {
    const [y, m, d] = day.split("-").map(Number) as [number, number, number];
    return zonedWallTimeToUtc(y, m, d, 0, 0, timeZone);
  };
  return { start: at(from), end: at(addDays(to, 1)) };
}

const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export function weekCalendar(stored: readonly StoredEvent[], settings: TradingSettings, now: Date): WeekCalendar {
  const today = dateKeyIn(now, settings.timeZone);
  const { from, to } = tradingWeek(today);
  const inWeek = stored.filter((e) => {
    const day = dateKeyIn(e.at, settings.timeZone);
    return day >= from && day <= to;
  });
  const usual = new Set(inWeek.filter((e) => e.timeBasis === "usual").map((e) => {
    const i = toCalendarItem(e, settings.timeZone);
    return `${i.currency.toUpperCase()}|${i.date}|${i.time}`;
  }));
  const releases = groupReleases(
    inWeek.map((e) => toCalendarItem(e, settings.timeZone)),
    settings,
  );
  const events: WeekEvent[] = [];
  let unruled = 0;
  for (const release of releases) {
    const restriction = newsRestriction(release, settings);
    if (restriction.kind === "none") {
      unruled += 1;
      continue;
    }
    const key = `${release.currency}|${release.date}|${release.time}`;
    events.push({
      key,
      date: release.date,
      dayLabel: dayLabel(release.date),
      time: release.time,
      currency: release.currency,
      names: [...new Set(release.items.map((i) => i.name))],
      restriction,
      usualTime: usual.has(key),
      today: release.date === today,
    });
  }
  return { from, to, events, unruled };
}

/** One line on the Dashboard's Today card: a release today and what your rules say about it. */
export interface NewsLine {
  readonly key: string;
  readonly time: string;
  /** The rule's name for the release, e.g. "CPI". */
  readonly release: string;
  readonly text: string;
  readonly tone: "rule" | "warning" | "info";
}

export function todayNewsLines(week: WeekCalendar, sessions: readonly { readonly id: string; readonly label: string }[]): NewsLine[] {
  const label = (id: string | null) => sessions.find((s) => s.id === id)?.label ?? "blocked";
  return week.events
    .filter((e) => e.today)
    .map((e): NewsLine => {
      const r = e.restriction;
      const base = { key: e.key, time: e.time };
      if (r.kind === "session-blocked")
        return r.session === null
          ? { ...base, release: r.matched, text: "Outside your sessions: no session to block", tone: "info" }
          : { ...base, release: r.matched, text: `No trading the ${label(r.session)} session${r.cancelPendingAt ? ` · cancel limits at ${r.cancelPendingAt}` : ""}`, tone: "rule" };
      if (r.kind === "no-entries") return { ...base, release: r.matched, text: `No new entries ${r.from}–${r.to}`, tone: "rule" };
      if (r.kind === "warning") return { ...base, release: r.reason, text: "Not a rule", tone: "warning" };
      return { ...base, release: e.names[0] ?? "", text: "", tone: "info" };
    });
}
