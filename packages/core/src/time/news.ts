import { newsCatalogueEntry } from "../settings/news-catalogue";
import type { NewsMode, TradingSettings } from "../settings/types";
import { sessionScheduleForDate } from "./sessions";
import { TZ_UK, wallTime, zonedWallTimeToUtc } from "./zones";

/**
 * A user's news rules (3R-ii-a) applied to an economic calendar. The user picks releases from the
 * news catalogue and says what each does: block the session, stop new entries for ± N minutes, or
 * warn. The calendar's impact label is never used: only the user's list decides.
 *
 * - Line items with the same currency, date and time are one release.
 * - The strongest match wins: a session block, then a window, then a warning, in the user's order.
 *
 * Ikram's rules (risk_management.md §4, 18 Nov 2026) are the London/NY FX template: US CPI, NFP and
 * FOMC block the session; Retail Sales and Core PCE stop entries for 15 minutes either side; FOMC
 * minutes and Fed speeches, ECB / BoC decisions and euro-area / Canadian CPI and jobs are warnings.
 */

/** One calendar line item, on the settings' display clock. */
export interface CalendarItem {
  /** ISO currency of the release, e.g. "USD", "EUR", "CAD". */
  readonly currency: string;
  /** "YYYY-MM-DD" in the display zone. */
  readonly date: string;
  /** "HH:MM" in the display zone. */
  readonly time: string;
  readonly name: string;
}

/** Line items released together: one event ("one release, one event"). */
export interface Release {
  readonly currency: string;
  readonly date: string;
  readonly time: string;
  readonly at: Date;
  readonly items: readonly CalendarItem[];
}

export type NewsRestriction =
  /** No trading the session; cancel pending limits; flag open positions. */
  | {
      readonly kind: "session-blocked";
      /** The release's label in the catalogue, e.g. "CPI". */
      readonly matched: string;
      /**
       * The session id blocked: the entries-allowed session the release falls in, or the late-release
       * rule's session. Null when neither applies (for Ikram: a release before London opens, Q37).
       */
      readonly session: string | null;
      /** "HH:MM": the cancel lead time before the release, or the blocked session's start if earlier. Null with no cancel rule. */
      readonly cancelPendingAt: string | null;
      /** Open positions are flagged "close before high impact". */
      readonly closeOpenPositions: true;
    }
  /** No new entries from N min before to N min after, wherever the release falls. */
  | {
      readonly kind: "no-entries";
      readonly matched: string;
      readonly start: Date;
      readonly end: Date;
      /** "HH:MM", bounds included (13:15–13:45 for a 13:30 release at 15 minutes). */
      readonly from: string;
      readonly to: string;
      readonly cancelPendingAt: string | null;
    }
  /** Shown as "not a rule"; blocks nothing. */
  | { readonly kind: "warning"; readonly reason: string }
  | { readonly kind: "none" };

/** The instant a date and time name in a zone (DST-aware). */
export function zonedInstant({ date, time }: { readonly date: string; readonly time: string }, timeZone: string): Date {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!d) throw new Error(`Expected a date as YYYY-MM-DD, got "${date}"`);
  if (!t || Number(t[1]) > 23 || Number(t[2]) > 59) throw new Error(`Expected a time as HH:MM, got "${time}"`);
  return zonedWallTimeToUtc(Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2]), timeZone);
}

/** The instant a UK date and time name (DST-aware). */
export const ukInstant = (at: { readonly date: string; readonly time: string }): Date => zonedInstant(at, TZ_UK);

const clockOf = (instant: Date, timeZone: string) => {
  const w = wallTime(instant, timeZone);
  return `${String(w.hour).padStart(2, "0")}:${String(w.minute).padStart(2, "0")}`;
};

const matches = (name: string, patterns: readonly string[]) => patterns.some((p) => new RegExp(p, "i").test(name));

/** Group line items into releases: same currency, date and time = one release. Sorted by time. */
export function groupReleases(items: readonly CalendarItem[], clock: { readonly timeZone: string }): Release[] {
  const groups = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const key = `${item.currency.toUpperCase()}|${item.date}|${item.time}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()]
    .map((g) => ({ currency: g[0]!.currency.toUpperCase(), date: g[0]!.date, time: g[0]!.time, at: zonedInstant(g[0]!, clock.timeZone), items: g }))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

/**
 * The session a blocking release blocks, on the release's own date (so the real session times of
 * that date, which is right in weeks when the clocks differ): the late-release rule's session from
 * its start on, otherwise the entries-allowed session the release falls in, otherwise none.
 */
function blockedSessionFor(release: Release, settings: TradingSettings): string | null {
  // The day before too: a session that crosses midnight may have started then.
  const [y, m, d] = release.date.split("-").map(Number) as [number, number, number];
  const prev = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  const schedule = [...sessionScheduleForDate(prev, settings).filter((b) => b.end.getTime() > release.at.getTime()), ...sessionScheduleForDate(release.date, settings)];
  const at = release.at.getTime();
  const late = settings.news.lateRelease;
  if (late) {
    const from = schedule.find((b) => b.id === late.fromSessionId);
    if (from && at >= from.start.getTime()) return late.blocksSessionId;
  }
  const inside = schedule.find((b) => settings.sessions.find((s) => s.id === b.id)?.entriesAllowed && at >= b.start.getTime() && at < b.end.getTime());
  return inside?.id ?? null;
}

/** The restriction one release puts on trading, under the user's news rules. */
export function newsRestriction(release: Release, settings: TradingSettings): NewsRestriction {
  const minute = 60_000;
  const names = release.items.map((i) => i.name);
  const lead = settings.news.cancelPendingMinutesBefore;
  const cancelBefore = lead === null ? null : new Date(release.at.getTime() - lead * minute);
  const clock = (d: Date | null) => (d ? clockOf(d, settings.timeZone) : null);
  const matching = (mode: NewsMode) =>
    settings.news.releases
      .filter((r) => r.mode === mode)
      .map((r) => ({ setting: r, entry: newsCatalogueEntry(r.key) }))
      .find(({ entry }) => entry && entry.currencies.includes(release.currency) && names.some((n) => matches(n, entry.patterns)));

  const block = matching("session");
  if (block) {
    const session = blockedSessionFor(release, settings);
    const sessionStart = session ? sessionScheduleForDate(release.date, settings).find((s) => s.id === session)?.start : undefined;
    const cancel = cancelBefore && sessionStart && sessionStart < cancelBefore ? sessionStart : cancelBefore;
    return { kind: "session-blocked", matched: block.entry!.label, session, cancelPendingAt: clock(cancel), closeOpenPositions: true };
  }
  const window = matching("window");
  if (window) {
    const span = (window.setting.minutes ?? 0) * minute;
    const start = new Date(release.at.getTime() - span);
    const end = new Date(release.at.getTime() + span);
    return { kind: "no-entries", matched: window.entry!.label, start, end, from: clock(start)!, to: clock(end)!, cancelPendingAt: clock(cancelBefore) };
  }
  const warn = matching("warn");
  if (warn) return { kind: "warning", reason: warn.entry!.label };
  return { kind: "none" };
}

/** Whether an entry at this instant falls inside a no-entries window (bounds included, across midnight too). */
export function isInsideNoEntryWindow(restriction: NewsRestriction, entry: Date): boolean {
  if (restriction.kind !== "no-entries") return false;
  return entry.getTime() >= restriction.start.getTime() && entry.getTime() <= restriction.end.getTime();
}
