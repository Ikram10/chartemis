import { RULES } from "../config/rules";

/**
 * News rules (risk_management.md §4), applied to one economic-calendar event. The event's
 * impact label from the calendar is never used: only the rule list decides (design-direction
 * §2.6, "using Ikram's rules, not the calendar's impact label").
 */
export type NewsRestriction =
  /** CPI, NFP, FOMC: no trading the session that contains the release. */
  | { readonly kind: "session-blocked"; readonly matched: string }
  /** Retail Sales, Core PCE: no new entries from 15 min before to 15 min after; cancel pending limits 15 min before. */
  | {
      readonly kind: "no-entries";
      readonly matched: string;
      /** "HH:MM", UK, inclusive bounds as written in the doc ("13:15–13:45 UK for a 13:30 release"). */
      readonly from: string;
      readonly to: string;
      readonly cancelPendingAt: string;
    }
  /** Not named by the rules. */
  | { readonly kind: "none" };

const toMinutes = (hhmm: string) => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!match) throw new Error(`Expected a UK time as HH:MM, got "${hhmm}"`);
  const [h, m] = [Number(match[1]), Number(match[2])];
  if (h > 23 || m > 59) throw new Error(`Not a time: "${hhmm}"`);
  return h * 60 + m;
};
const toClock = (minutes: number) => {
  const wrapped = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
};

/** Whole-word, case-insensitive match of a rule name inside the calendar's event name. */
const names = (eventName: string, list: readonly string[]) =>
  list.find((rule) => new RegExp(`(^|[^A-Za-z])${rule.replace(/ /g, "\\s+")}([^A-Za-z]|$)`, "i").test(eventName));

/**
 * The restriction an event puts on trading. `releaseUk` is the release time on the UK clock
 * ("13:30"). A session block wins over an entry window if a name somehow matches both.
 */
export function newsRestriction(eventName: string, releaseUk: string): NewsRestriction {
  const release = toMinutes(releaseUk);
  const blocked = names(eventName, RULES.news.blockedSessionEvents.value);
  if (blocked) return { kind: "session-blocked", matched: blocked };
  const windowed = names(eventName, RULES.news.windowEvents.value);
  if (windowed) {
    const span = RULES.news.windowMinutes.value;
    return {
      kind: "no-entries",
      matched: windowed,
      from: toClock(release - span),
      to: toClock(release + span),
      cancelPendingAt: toClock(release - RULES.news.cancelPendingMinutesBefore.value),
    };
  }
  return { kind: "none" };
}

/** Whether a UK clock time falls inside a no-entries window (bounds included). */
export function isInsideNoEntryWindow(restriction: NewsRestriction, timeUk: string): boolean {
  if (restriction.kind !== "no-entries") return false;
  const t = toMinutes(timeUk);
  return t >= toMinutes(restriction.from) && t <= toMinutes(restriction.to);
}
