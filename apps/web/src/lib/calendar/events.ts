import { dateKeyIn, groupReleases, newsRestriction, toCalendarItem, zonedWallTimeToUtc, type NewsRestriction, type TradingSettings } from "@chartemis/core";

/**
 * The week's economic calendar with your news rules applied (Phase 4D-ii), shared by the lab and
 * the app. Releases are read as the rules read them (one currency, date and time = one release,
 * risk_management §4). Only releases your rules cover are listed; the rest are counted. For display,
 * releases on one day with the same name and the same restriction share a row (the FOMC statement
 * at 19:00 and its press conference at 19:30 are one "FOMC" row with both times).
 */

/** A stored event (economic_events) or a parsed sample. */
export interface StoredEvent {
  readonly title: string;
  readonly currency: string;
  readonly at: Date;
  readonly timeBasis: "published" | "usual";
}

export interface CalendarRow {
  readonly key: string;
  /** One plain name, the same on the calendar and the Today card: "FOMC", "CPI", "BoC rate decision". */
  readonly name: string;
  /** "HH:MM" in your zone, in order. */
  readonly times: readonly string[];
  /** The sources' own titles, shown small under the name. */
  readonly details: readonly string[];
  readonly currency: string;
  /** The restriction of the row's first release (every release in a row shares it). */
  readonly restriction: NewsRestriction;
  /** A source gives only the date; the time is its usual one. */
  readonly usualTime: boolean;
}

export interface CalendarDay {
  /** "YYYY-MM-DD" in your zone. */
  readonly date: string;
  /** "Wed 9 Dec" */
  readonly label: string;
  readonly today: boolean;
  readonly rows: readonly CalendarRow[];
}

export interface WeekCalendar {
  /** Mon–Fri of the week shown, "YYYY-MM-DD". */
  readonly from: string;
  readonly to: string;
  /** The date now in your zone; before `from` at a weekend. */
  readonly today: string;
  readonly days: readonly CalendarDay[];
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

/**
 * A release's plain name. Rules and windows name it by the rule ("CPI", "FOMC"); a warning's rule is
 * a group ("ECB or BoC rate decision"), so the currency and the sources' titles say which one it is.
 */
export function releaseName(restriction: NewsRestriction, currency: string, titles: readonly string[]): string {
  if (restriction.kind === "session-blocked" || restriction.kind === "no-entries") return restriction.matched;
  if (restriction.kind === "warning") {
    const area = currency === "CAD" ? "Canadian" : currency === "EUR" ? "Euro-area" : currency;
    switch (restriction.reason) {
      case "ECB or BoC rate decision":
        return currency === "CAD" ? "BoC rate decision" : currency === "EUR" ? "ECB rate decision" : restriction.reason;
      case "Euro-area or Canadian CPI":
        return `${area} CPI`;
      case "Euro-area or Canadian jobs":
        return `${area} jobs`;
      case "FOMC minutes or Fed speech":
        return titles.some((t) => /\bminutes\b/i.test(t)) ? "FOMC minutes" : titles.some((t) => /\btestimony\b/i.test(t)) ? "Fed testimony" : "Fed speech";
      default:
        return restriction.reason;
    }
  }
  return titles[0] ?? "";
}

/** Two restrictions that read the same on screen (same rule, session or window bounds aside, same cancel time). */
const sameRestriction = (a: NewsRestriction, b: NewsRestriction) =>
  a.kind === b.kind &&
  (a.kind !== "session-blocked" || (b.kind === "session-blocked" && a.session === b.session && a.cancelPendingAt === b.cancelPendingAt)) &&
  (a.kind !== "warning" || (b.kind === "warning" && a.reason === b.reason));

export function weekCalendar(stored: readonly StoredEvent[], settings: TradingSettings, now: Date): WeekCalendar {
  const today = dateKeyIn(now, settings.timeZone);
  const { from, to } = tradingWeek(today);
  const inWeek = stored.filter((e) => {
    const day = dateKeyIn(e.at, settings.timeZone);
    return day >= from && day <= to;
  });
  const keyOf = (currency: string, date: string, time: string) => `${currency.toUpperCase()}|${date}|${time}`;
  const usual = new Set(
    inWeek
      .filter((e) => e.timeBasis === "usual")
      .map((e) => {
        const i = toCalendarItem(e, settings.timeZone);
        return keyOf(i.currency, i.date, i.time);
      }),
  );
  const releases = groupReleases(
    inWeek.map((e) => toCalendarItem(e, settings.timeZone)),
    settings,
  );

  const days = new Map<string, CalendarRow[]>();
  let unruled = 0;
  for (const release of releases) {
    const restriction = newsRestriction(release, settings);
    if (restriction.kind === "none") {
      unruled += 1;
      continue;
    }
    const details = [...new Set(release.items.map((i) => i.name))];
    const name = releaseName(restriction, release.currency, details);
    const rows = days.get(release.date) ?? [];
    const prev = rows.find((r) => r.name === name && r.currency === release.currency && sameRestriction(r.restriction, restriction) && restriction.kind !== "no-entries");
    const isUsual = usual.has(keyOf(release.currency, release.date, release.time));
    if (prev) {
      rows[rows.indexOf(prev)] = { ...prev, times: [...prev.times, release.time], details: [...new Set([...prev.details, ...details])], usualTime: prev.usualTime || isUsual };
    } else {
      rows.push({ key: keyOf(release.currency, release.date, release.time), name, times: [release.time], details, currency: release.currency, restriction, usualTime: isUsual });
    }
    days.set(release.date, rows);
  }
  return {
    from,
    to,
    today,
    days: [...days.entries()].map(([date, rows]) => ({ date, label: dayLabel(date), today: date === today, rows })),
    unruled,
  };
}

/** The week around today: the days before it, today (kept even with none of your releases), and the days after. */
export function splitWeek(week: WeekCalendar): { readonly earlier: readonly CalendarDay[]; readonly today: CalendarDay | null; readonly later: readonly CalendarDay[] } {
  const inWeek = week.today >= week.from && week.today <= week.to;
  return {
    earlier: week.days.filter((d) => d.date < week.today),
    today: inWeek ? (week.days.find((d) => d.today) ?? { date: week.today, label: dayLabel(week.today), today: true, rows: [] }) : null,
    later: week.days.filter((d) => d.date > week.today),
  };
}

/** One line on the Dashboard's Today card: a release today and what your rules say about it. */
export interface NewsLine {
  readonly key: string;
  /** "19:00, 19:30" */
  readonly times: string;
  readonly name: string;
  readonly text: string;
  readonly tone: "rule" | "warning" | "info";
  /** The session this release blocks today (your news rules), or null; the Today card skips it as the next session. */
  readonly blocks: string | null;
}

/** What a restriction asks of you, in one line (shared by the calendar's day rows and the Today card). */
export function restrictionLine(r: NewsRestriction, sessions: readonly { readonly id: string; readonly label: string }[]): { text: string; tone: NewsLine["tone"] } {
  const label = (id: string | null) => sessions.find((s) => s.id === id)?.label ?? "blocked";
  if (r.kind === "session-blocked")
    return r.session === null
      ? { text: "Outside your sessions: no session to block", tone: "info" }
      : { text: `No trading the ${label(r.session)} session${r.cancelPendingAt ? ` · cancel limits and close open positions by ${r.cancelPendingAt}` : ""}`, tone: "rule" };
  if (r.kind === "no-entries") return { text: `No new entries ${r.from}–${r.to}${r.cancelPendingAt ? ` · cancel limits by ${r.cancelPendingAt}` : ""}`, tone: "rule" };
  if (r.kind === "warning") return { text: "Not a rule", tone: "warning" };
  return { text: "", tone: "info" };
}

export function todayNewsLines(week: WeekCalendar, sessions: readonly { readonly id: string; readonly label: string }[]): NewsLine[] {
  const day = week.days.find((d) => d.today);
  return (day?.rows ?? []).map((row) => ({ key: row.key, times: row.times.join(", "), name: row.name, ...restrictionLine(row.restriction, sessions), blocks: row.restriction.kind === "session-blocked" ? row.restriction.session : null }));
}

const minutesOf = (hhmm: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
};

/**
 * The next upcoming release today (P1-2), for Dashboard's TodayBanner. Compares each line's release
 * times against the current wall time in the user's zone; returns the earliest release at or after
 * `now` (preferring non-session-blocked releases when a session block is already shown separately,
 * or returning the next release overall if none remain after filtering).
 */
export function nextNewsToday(lines: readonly NewsLine[], now: { readonly hour: number; readonly minute: number }): NewsLine | null {
  if (!lines.length) return null;
  const nowMin = now.hour * 60 + now.minute;
  const upcoming = lines.filter((line) => {
    const mins = line.times
      .split(",")
      .map(minutesOf)
      .filter((v): v is number => v !== null);
    return mins.some((m) => m >= nowMin);
  });
  return upcoming[0] ?? null;
}
