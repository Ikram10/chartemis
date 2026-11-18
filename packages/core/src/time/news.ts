import { RULES } from "../config/rules";
import { sessionAt, type SessionDef } from "./sessions";
import { TZ_UK, wallTime, zonedWallTimeToUtc } from "./zones";

/**
 * News rules (risk_management.md §4), applied to one economic-calendar event. The event's
 * impact label from the calendar is never used: only the rule list decides (design-direction
 * §2.6, "using Ikram's rules, not the calendar's impact label").
 *
 * PROVISIONAL name matching: an event counts when its name contains a rule name as whole words
 * ("Core CPI m/m" → CPI). Calendars also spell releases out ("Non-Farm Employment Change",
 * "Federal Funds Rate", "Core Personal Consumption Expenditures"), and the doc does not say which
 * calendar names, which currencies, or whether FOMC minutes and speeches count. Those are open
 * questions for Ikram (handoff Q31–Q35); until answered, this must not drive real trading days.
 */
export type NewsRestriction =
  /** CPI, NFP, FOMC: no trading the session that contains the release. */
  | {
      readonly kind: "session-blocked";
      readonly matched: string;
      /** The session the release falls in; null when it falls outside every session (Q34). */
      readonly session: SessionDef | null;
    }
  /** Retail Sales, Core PCE: no new entries from 15 min before to 15 min after; cancel pending limits 15 min before. */
  | {
      readonly kind: "no-entries";
      readonly matched: string;
      /** Bounds included, as written in the doc ("13:15–13:45 UK for a 13:30 release"). */
      readonly start: Date;
      readonly end: Date;
      /** "HH:MM", UK clock, for display. */
      readonly from: string;
      readonly to: string;
      readonly cancelPendingAt: string;
    }
  /** Not named by the rules. */
  | { readonly kind: "none" };

/** A release time on the UK clock: date "YYYY-MM-DD" and time "HH:MM". */
export interface UkDateTime {
  readonly date: string;
  readonly time: string;
}

/** The instant a UK date and time names (DST-aware). */
export function ukInstant({ date, time }: UkDateTime): Date {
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

/** Whole-word, case-insensitive match of a rule name inside the calendar's event name. */
const names = (eventName: string, list: readonly string[]) =>
  list.find((rule) => new RegExp(`(^|[^A-Za-z])${rule.replace(/ /g, "\\s+")}([^A-Za-z]|$)`, "i").test(eventName));

/** The restriction an event puts on trading. A session block wins if a name matches both lists. */
export function newsRestriction(eventName: string, release: UkDateTime): NewsRestriction {
  const at = ukInstant(release);
  const blocked = names(eventName, RULES.news.blockedSessionEvents.value);
  if (blocked) return { kind: "session-blocked", matched: blocked, session: sessionAt(at) };
  const windowed = names(eventName, RULES.news.windowEvents.value);
  if (windowed) {
    const minute = 60_000;
    const start = new Date(at.getTime() - RULES.news.windowMinutes.value * minute);
    const end = new Date(at.getTime() + RULES.news.windowMinutes.value * minute);
    const cancel = new Date(at.getTime() - RULES.news.cancelPendingMinutesBefore.value * minute);
    return { kind: "no-entries", matched: windowed, start, end, from: clockUk(start), to: clockUk(end), cancelPendingAt: clockUk(cancel) };
  }
  return { kind: "none" };
}

/** Whether an entry at this instant falls inside a no-entries window (bounds included, across midnight too). */
export function isInsideNoEntryWindow(restriction: NewsRestriction, entry: Date): boolean {
  if (restriction.kind !== "no-entries") return false;
  return entry.getTime() >= restriction.start.getTime() && entry.getTime() <= restriction.end.getTime();
}
