/**
 * Add trade's times (V1.1 P1-5): the date is typed once and each fill takes a plain `HH:MM` (seconds
 * optional), with "next day" for a fill after midnight, as the backtest entry row does. The form still
 * holds each fill's full wall time ("YYYY-MM-DDTHH:MM[:SS]"), so core reads it exactly as before.
 */

const CLOCK = /^([01]?\d|2[0-3]):?([0-5]\d)(?::?([0-5]\d))?$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "8:42" → "08:42", "084205" → "08:42:05"; null when it isn't a time of day. */
export function normaliseClock(text: string): string | null {
  const m = CLOCK.exec(text.trim());
  if (!m) return null;
  const hh = m[1]!.padStart(2, "0");
  return m[3] ? `${hh}:${m[2]}:${m[3]}` : `${hh}:${m[2]}`;
}

/** The calendar day after a "YYYY-MM-DD" date. */
export function nextDate(date: string): string {
  const m = DATE.exec(date);
  if (!m) return date;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1));
  return d.toISOString().slice(0, 10);
}

/** A fill's wall time from the trade's date, its clock and "next day"; "" until both are valid. */
export function composeTime(date: string, clock: string, nextDay: boolean): string {
  const c = normaliseClock(clock);
  if (!c || !DATE.test(date)) return "";
  return `${nextDay ? nextDate(date) : date}T${c}`;
}

/** Splits a stored wall time back into its date and clock, for a form that starts filled. */
export function splitTime(time: string): { date: string; clock: string } {
  const [date = "", clock = ""] = time.split("T");
  return { date, clock };
}
