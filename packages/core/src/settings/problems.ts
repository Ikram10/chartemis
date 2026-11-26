/**
 * What a user's trading settings must satisfy to be saved (3R-ii-a). The database checks the same
 * (0016), so the settings pages can show a problem beside its field before a save is refused.
 */

import { isValidTimeZone } from "../accounts/limits";
import { LINE_BREAK } from "../models/types";
import { hasJanuarySummerTime } from "../time/sessions";
import { newsCatalogueEntry } from "./news-catalogue";
import type { Instrument, TradingSettings } from "./types";

export const SETTINGS_LIMITS = { label: 40, sessions: 12, windows: 24, instruments: 100, symbol: 20 } as const;

const DAY = 24 * 60;
const finite = (n: number) => typeof n === "number" && Number.isFinite(n);
const between = (n: number | null, lo: number, hi: number) => n === null || (finite(n) && n >= lo && n <= hi);
const isClock = (m: number) => Number.isInteger(m) && m >= 0 && m < DAY;
const minutesOf = (start: number, end: number) => (end > start ? end - start : end + DAY - start);
/** The minutes a block covers on the 24-hour clock, as [from, to) ranges that never cross midnight. */
const spans = (start: number, end: number): [number, number][] => (end > start ? [[start, end]] : [[start, DAY], [0, end]]);
const overlaps = (a: [number, number][], b: [number, number][]) => a.some(([s1, e1]) => b.some(([s2, e2]) => s1 < e2 && s2 < e1));
const inside = (inner: [number, number][], outer: [number, number][]) => inner.every(([s, e]) => outer.some(([os, oe]) => s >= os && e <= oe));

function label(problems: string[], where: string, value: string) {
  const v = value.trim();
  if (!v) problems.push(`${where} needs a name.`);
  else if (v.length > SETTINGS_LIMITS.label) problems.push(`${where}: the name is longer than ${SETTINGS_LIMITS.label} characters.`);
  else if (LINE_BREAK.test(value)) problems.push(`${where}: a name is one line.`);
}

export function settingsProblems(s: TradingSettings): string[] {
  const problems: string[] = [];
  const r = s.risk;
  if (!between(r.maxRiskPct, 0.01, 100)) problems.push("Risk per trade must be above 0% and at most 100%.");
  if (!between(r.discretionRiskPct, 0.01, 100)) problems.push("Discretionary risk must be above 0% and at most 100%.");
  else if (r.discretionRiskPct !== null && r.maxRiskPct !== null && r.discretionRiskPct > r.maxRiskPct)
    problems.push("Discretionary risk can't be above your risk per trade.");
  if (!between(r.dailyStopPct, -100, -0.01)) problems.push("The daily stop must be a loss: below 0% and no lower than −100%.");
  if (r.maxTradesPerDay !== null && !(Number.isInteger(r.maxTradesPerDay) && r.maxTradesPerDay >= 1 && r.maxTradesPerDay <= 100))
    problems.push("Trades per day must be a whole number from 1 to 100.");
  if (!between(r.maxOpenRiskPct, 0.01, 100)) problems.push("Open risk must be above 0% and at most 100%.");
  if (r.drawdown) {
    const d = r.drawdown;
    if (!between(d.triggerPct, -100, -0.01)) problems.push("The drawdown rule's trigger must be a loss: below 0%.");
    if (!between(d.reducedRiskPct, 0.01, 100)) problems.push("The drawdown rule's reduced risk must be above 0%.");
    else if (r.maxRiskPct !== null && d.reducedRiskPct >= r.maxRiskPct) problems.push("The drawdown rule's reduced risk must be below your risk per trade.");
    if (!(finite(d.restoreFraction) && d.restoreFraction > 0 && d.restoreFraction <= 1)) problems.push("The drawdown rule restores after more than 0% and at most 100% is recovered.");
  }

  if (!isValidTimeZone(s.timeZone)) problems.push(`"${s.timeZone}" is not a time zone.`);
  if (s.anchorZone !== null && !isValidTimeZone(s.anchorZone)) problems.push(`"${s.anchorZone}" is not a time zone.`);
  if (s.anchorZone !== null && s.anchorZone === s.timeZone) problems.push("Anchor to a different time zone, or turn the anchor off.");
  // Q114 (Ikram, 26 Nov): anchoring only where mid-January is both zones' normal season.
  else if (s.anchorZone !== null && isValidTimeZone(s.timeZone) && isValidTimeZone(s.anchorZone)) {
    const south = [s.timeZone, s.anchorZone].filter((z) => hasJanuarySummerTime(z));
    if (south.length) problems.push(`${south.join(" and ")} keeps summer time in January, so sessions can't be anchored here. Turn the anchor off and write the times in your own zone.`);
  }

  if (s.sessions.length > SETTINGS_LIMITS.sessions) problems.push(`At most ${SETTINGS_LIMITS.sessions} sessions.`);
  const ids = new Set<string>();
  const labels = new Set<string>();
  s.sessions.forEach((x, i) => {
    const where = x.label.trim() || `Session ${i + 1}`;
    label(problems, where, x.label);
    if (ids.has(x.id)) problems.push(`${where}: its id is used twice.`);
    ids.add(x.id);
    if (labels.has(x.label.trim().toLowerCase())) problems.push(`${where}: another session has this name.`);
    labels.add(x.label.trim().toLowerCase());
    if (!isClock(x.start) || !isClock(x.end)) problems.push(`${where}: start and end must be times of day.`);
    else if (x.start === x.end) problems.push(`${where}: it must end after it starts.`);
  });
  for (let i = 0; i < s.sessions.length; i++)
    for (let j = i + 1; j < s.sessions.length; j++) {
      const a = s.sessions[i]!;
      const b = s.sessions[j]!;
      if (isClock(a.start) && isClock(a.end) && isClock(b.start) && isClock(b.end) && a.start !== a.end && b.start !== b.end && overlaps(spans(a.start, a.end), spans(b.start, b.end)))
        problems.push(`${a.label.trim() || `Session ${i + 1}`} and ${b.label.trim() || `Session ${j + 1}`} overlap.`);
    }

  if (s.executionWindows.length > SETTINGS_LIMITS.windows) problems.push(`At most ${SETTINGS_LIMITS.windows} execution windows.`);
  const windowIds = new Set<string>();
  const windowLabels = new Set<string>();
  s.executionWindows.forEach((w, i) => {
    const where = w.label.trim() || `Window ${i + 1}`;
    label(problems, where, w.label);
    if (windowIds.has(w.id)) problems.push(`${where}: its id is used twice.`);
    windowIds.add(w.id);
    if (windowLabels.has(w.label.trim().toLowerCase())) problems.push(`${where}: another window has this name.`);
    windowLabels.add(w.label.trim().toLowerCase());
    const session = s.sessions.find((x) => x.id === w.sessionId);
    if (!session) problems.push(`${where}: its session is missing.`);
    if (!isClock(w.start) || !isClock(w.end) || w.start === w.end) problems.push(`${where}: start and end must be times of day, end after start.`);
    else if (session && isClock(session.start) && isClock(session.end) && session.start !== session.end && !inside(spans(w.start, w.end), spans(session.start, session.end)))
      problems.push(`${where} must sit inside ${session.label.trim() || "its session"}.`);
    else if (session && minutesOf(w.start, w.end) > minutesOf(session.start, session.end)) problems.push(`${where} is longer than its session.`);
  });

  for (let i = 0; i < s.executionWindows.length; i++)
    for (let j = i + 1; j < s.executionWindows.length; j++) {
      const a = s.executionWindows[i]!;
      const b = s.executionWindows[j]!;
      if ([a.start, a.end, b.start, b.end].every(isClock) && a.start !== a.end && b.start !== b.end && overlaps(spans(a.start, a.end), spans(b.start, b.end)))
        problems.push(`${a.label.trim() || `Window ${i + 1}`} and ${b.label.trim() || `Window ${j + 1}`} overlap.`);
    }

  const keys = new Set<string>();
  s.news.releases.forEach((n) => {
    const entry = newsCatalogueEntry(n.key);
    if (!entry) {
      problems.push(`Unknown news release "${n.key}".`);
      return;
    }
    if (keys.has(n.key)) problems.push(`${entry.label} is listed twice.`);
    keys.add(n.key);
    if (!["session", "window", "warn"].includes(n.mode)) problems.push(`${entry.label}: unknown rule.`);
    if (n.mode === "window" && !(n.minutes !== null && Number.isInteger(n.minutes) && n.minutes >= 1 && n.minutes <= 240))
      problems.push(`${entry.label}: the window is a whole number of minutes from 1 to 240.`);
  });
  const lead = s.news.cancelPendingMinutesBefore;
  if (lead !== null && !(Number.isInteger(lead) && lead >= 0 && lead <= 240)) problems.push("Cancel limits a whole number of minutes before, from 0 to 240.");
  const late = s.news.lateRelease;
  if (late) {
    if (!s.sessions.some((x) => x.id === late.fromSessionId)) problems.push("The late-release rule starts from a session you don't have.");
    const blocks = s.sessions.find((x) => x.id === late.blocksSessionId);
    if (!blocks) problems.push("The late-release rule blocks a session you don't have.");
    else if (!blocks.entriesAllowed) problems.push(`The late-release rule must block a session with entries allowed, not ${blocks.label}.`);
    else {
      const from = s.sessions.find((x) => x.id === late.fromSessionId);
      if (from && blocks.start < from.start) problems.push(`The late-release rule can't block ${blocks.label}: it is over by the time ${from.label} starts.`);
    }
  }
  return problems;
}

export function instrumentProblems(instruments: readonly Pick<Instrument, "id" | "symbol" | "label" | "pipSize" | "pipValue">[]): string[] {
  const problems: string[] = [];
  if (instruments.length > SETTINGS_LIMITS.instruments) problems.push(`At most ${SETTINGS_LIMITS.instruments} instruments.`);
  const symbols = new Set<string>();
  instruments.forEach((i, n) => {
    const where = i.symbol.trim() || `Instrument ${n + 1}`;
    const sym = i.symbol.trim();
    if (!/^[A-Za-z0-9._/-]{1,20}$/.test(sym)) problems.push(`${where}: a symbol is 1–${SETTINGS_LIMITS.symbol} letters, digits or . _ / -.`);
    if (symbols.has(sym.toUpperCase())) problems.push(`${where} is listed twice.`);
    symbols.add(sym.toUpperCase());
    label(problems, where, i.label);
    if (!(finite(i.pipSize) && i.pipSize > 0 && i.pipSize <= 1000)) problems.push(`${where}: the pip size must be above 0.`);
    if (!(finite(i.pipValue.amount) && i.pipValue.amount > 0 && i.pipValue.amount <= 1_000_000)) problems.push(`${where}: the pip value must be above 0.`);
  });
  return problems;
}
