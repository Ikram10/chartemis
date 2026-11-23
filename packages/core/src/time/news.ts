import { RULES } from "../config/rules";
import { sessionScheduleForUkDate } from "./sessions";
import { TZ_UK, wallTime, zonedWallTimeToUtc } from "./zones";

/**
 * News rules (risk_management.md §4, Ikram's wording of 18 Nov 2026) applied to an economic
 * calendar. The calendar's impact label is never used: only the rule lists decide.
 *
 * - Line items with the same currency, date and time are one release.
 * - Rules act on US releases only: CPI, NFP, FOMC block a session; Retail Sales and Core PCE
 *   stop new entries for 15 minutes either side.
 * - FOMC minutes, Fed speeches, and ECB / BoC / euro-area / Canadian CPI and jobs releases are
 *   warnings: shown, never blocking.
 */

/** One calendar line item, UK clock. */
export interface CalendarItem {
  /** ISO currency of the release, e.g. "USD", "EUR", "CAD". */
  readonly currency: string;
  /** "YYYY-MM-DD", UK. */
  readonly date: string;
  /** "HH:MM", UK. */
  readonly time: string;
  readonly name: string;
}

/** Line items released together: one event (risk_management §4, "one release, one event"). */
export interface Release {
  readonly currency: string;
  readonly date: string;
  readonly time: string;
  readonly at: Date;
  readonly items: readonly CalendarItem[];
}

export type BlockedSession = "london" | "newYork";

export type NewsRestriction =
  /** CPI, NFP, FOMC: no trading the session; cancel pending limits; flag open positions. */
  | {
      readonly kind: "session-blocked";
      readonly matched: "CPI" | "NFP" | "FOMC";
      /**
       * The session blocked: the one the release falls in, or New York for a release in the
       * London Lull or after the New York close. Null for a release before London opens, which
       * the rules do not cover (handoff Q37).
       */
      readonly session: BlockedSession | null;
      /** "HH:MM" UK: 15 min before the release, or the blocked session's start, whichever is earlier. */
      readonly cancelPendingAt: string;
      /** Open positions are flagged "close before high impact". */
      readonly closeOpenPositions: true;
    }
  /** Retail Sales, Core PCE: no new entries from 15 min before to 15 min after, wherever the release falls. */
  | {
      readonly kind: "no-entries";
      readonly matched: "Retail Sales" | "Core PCE";
      readonly start: Date;
      readonly end: Date;
      /** "HH:MM" UK, bounds included (doc example: 13:15–13:45 for a 13:30 release). */
      readonly from: string;
      readonly to: string;
      readonly cancelPendingAt: string;
    }
  /** Shown as "not a rule"; blocks nothing. */
  | { readonly kind: "warning"; readonly reason: string }
  | { readonly kind: "none" };

/** The instant a UK date and time names (DST-aware). */
export function ukInstant({ date, time }: { readonly date: string; readonly time: string }): Date {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!d) throw new Error(`Expected a UK date as YYYY-MM-DD, got "${date}"`);
  if (!t || Number(t[1]) > 23 || Number(t[2]) > 59) throw new Error(`Expected a UK time as HH:MM, got "${time}"`);
  return zonedWallTimeToUtc(Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2]), TZ_UK);
}

const clockUk = (instant: Date) => {
  const w = wallTime(instant, TZ_UK);
  return `${String(w.hour).padStart(2, "0")}:${String(w.minute).padStart(2, "0")}`;
};

const matches = (name: string, patterns: readonly string[]) => patterns.some((p) => new RegExp(p, "i").test(name));

/** Group line items into releases: same currency, date and time = one release. Sorted by time. */
export function groupReleases(items: readonly CalendarItem[]): Release[] {
  const groups = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const key = `${item.currency.toUpperCase()}|${item.date}|${item.time}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()]
    .map((g) => ({ currency: g[0]!.currency.toUpperCase(), date: g[0]!.date, time: g[0]!.time, at: ukInstant(g[0]!), items: g }))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

/**
 * The session a blocking release blocks (risk_management §4): London if it falls in London;
 * New York if it falls in the Lull, in New York or after the close, all on the release's own UK
 * date (the real session times of that date, so DST-mismatch weeks are right). Null before
 * London opens, which the rules do not cover (handoff Q37).
 */
function blockedSessionFor(release: Release): BlockedSession | null {
  const schedule = sessionScheduleForUkDate(release.date);
  const at = release.at.getTime();
  const london = schedule.find((s) => s.id === "london")!;
  const lull = schedule.find((s) => s.id === "lull")!;
  if (at >= lull.start.getTime()) return RULES.news.lullOrAfterCloseBlocks.value;
  if (at >= london.start.getTime()) return "london";
  return null;
}

/** The restriction one release puts on trading. The strongest item wins: session block, then window, then warning. */
export function newsRestriction(release: Release): NewsRestriction {
  const minute = 60_000;
  const names = release.items.map((i) => i.name);
  const isRuleCurrency = release.currency === RULES.news.ruleCurrency.value;
  const releases = RULES.news.releases.value;
  const cancelBefore = new Date(release.at.getTime() - RULES.news.cancelPendingMinutesBefore.value * minute);

  if (isRuleCurrency) {
    for (const matched of ["CPI", "NFP", "FOMC"] as const) {
      if (!names.some((n) => matches(n, releases[matched].patterns))) continue;
      const session = blockedSessionFor(release);
      const sessionStart = session ? sessionScheduleForUkDate(release.date).find((s) => s.id === session)?.start : undefined;
      const cancel = sessionStart && sessionStart < cancelBefore ? sessionStart : cancelBefore;
      return { kind: "session-blocked", matched, session, cancelPendingAt: clockUk(cancel), closeOpenPositions: true };
    }
    for (const matched of ["Retail Sales", "Core PCE"] as const) {
      if (!names.some((n) => matches(n, releases[matched].patterns))) continue;
      const span = RULES.news.windowMinutes.value * minute;
      const start = new Date(release.at.getTime() - span);
      const end = new Date(release.at.getTime() + span);
      return { kind: "no-entries", matched, start, end, from: clockUk(start), to: clockUk(end), cancelPendingAt: clockUk(cancelBefore) };
    }
  }
  for (const [reason, warning] of Object.entries(RULES.news.warnings.value)) {
    const currencies: readonly string[] = warning.currencies;
    if (currencies.includes(release.currency) && names.some((n) => matches(n, warning.patterns))) return { kind: "warning", reason };
  }
  return { kind: "none" };
}

/** Whether an entry at this instant falls inside a no-entries window (bounds included, across midnight too). */
export function isInsideNoEntryWindow(restriction: NewsRestriction, entry: Date): boolean {
  if (restriction.kind !== "no-entries") return false;
  return entry.getTime() >= restriction.start.getTime() && entry.getTime() <= restriction.end.getTime();
}
