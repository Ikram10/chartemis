/**
 * What a user's trading settings must satisfy to be saved (3R-ii-a). The database checks the same
 * (0016), so the settings pages can show a problem beside its field before a save is refused.
 */

import { isValidTimeZone } from "../accounts/limits";
import { LINE_BREAK } from "../models/types";
import { hasJanuarySummerTime } from "../time/sessions";
import { newsCatalogueEntry } from "./news-catalogue";
import { SIZE_UNITS, STEP_NAMES, ASSET_CLASSES, type Instrument, type TradingSettings } from "./types";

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

function label(add: (message: string) => void, where: string, value: string) {
  const v = value.trim();
  if (!v) add(`${where} needs a name.`);
  else if (v.length > SETTINGS_LIMITS.label) add(`${where}: the name is longer than ${SETTINGS_LIMITS.label} characters.`);
  else if (LINE_BREAK.test(value)) add(`${where}: a name is one line.`);
}

/** One problem, with the field it belongs to (for showing it beside that field). */
export interface SettingsIssue {
  /**
   * "risk.maxRiskPct", "risk.drawdown.trigger", "timeZone", "session:<id>", "window:<id>",
   * "news:<key>", "news.cancel", "news.late", "instrument:<id>:pipSize"… A problem between two rows
   * (an overlap) is listed once for each, so both are marked.
   */
  readonly field: string;
  readonly message: string;
}

export function settingsIssues(s: TradingSettings): SettingsIssue[] {
  const issues: SettingsIssue[] = [];
  const add = (field: string, message: string) => issues.push({ field, message });
  const r = s.risk;
  if (!between(r.maxRiskPct, 0.01, 100)) add("risk.maxRiskPct", "Risk per trade must be above 0% and at most 100%.");
  if (!between(r.discretionRiskPct, 0.01, 100)) add("risk.discretionRiskPct", "Discretionary risk must be above 0% and at most 100%.");
  else if (r.discretionRiskPct !== null && r.maxRiskPct !== null && r.discretionRiskPct > r.maxRiskPct)
    add("risk.discretionRiskPct", "Discretionary risk can't be above your risk per trade.");
  if (!between(r.dailyStopPct, -100, -0.01)) add("risk.dailyStopPct", "The daily stop must be a loss of more than 0% and at most 100%.");
  if (r.maxTradesPerDay !== null && !(Number.isInteger(r.maxTradesPerDay) && r.maxTradesPerDay >= 1 && r.maxTradesPerDay <= 100))
    add("risk.maxTradesPerDay", "Trades per day must be a whole number from 1 to 100.");
  if (!between(r.maxOpenRiskPct, 0.01, 100)) add("risk.maxOpenRiskPct", "Open risk must be above 0% and at most 100%.");
  if (r.drawdown) {
    const d = r.drawdown;
    if (r.maxRiskPct === null) add("risk.drawdown", "The drawdown rule needs a risk per trade to return to. Turn Risk per trade on.");
    if (!between(d.triggerPct, -100, -0.01)) add("risk.drawdown.trigger", "The drawdown must be more than 0% and at most 100%.");
    if (!between(d.reducedRiskPct, 0.01, 100)) add("risk.drawdown.reduced", "The reduced risk must be above 0%.");
    else if (r.maxRiskPct !== null && d.reducedRiskPct >= r.maxRiskPct) add("risk.drawdown.reduced", "The reduced risk must be below your risk per trade.");
    if (!(finite(d.restoreFraction) && d.restoreFraction > 0 && d.restoreFraction <= 1)) add("risk.drawdown.restore", "Recover more than 0% and at most 100% of the drawdown.");
  }

  if (!isValidTimeZone(s.timeZone)) add("timeZone", `"${s.timeZone}" is not a time zone.`);
  if (s.anchorZone !== null && !isValidTimeZone(s.anchorZone)) add("anchorZone", `"${s.anchorZone}" is not a time zone.`);
  if (s.anchorZone !== null && s.anchorZone === s.timeZone) add("anchorZone", "Anchor to a different time zone, or turn the anchor off.");
  // Q114 (Ikram, 26 Nov): anchoring only where mid-January is both zones' normal season.
  else if (s.anchorZone !== null && isValidTimeZone(s.timeZone) && isValidTimeZone(s.anchorZone)) {
    const south = [s.timeZone, s.anchorZone].filter((z) => hasJanuarySummerTime(z));
    if (south.length) add("anchorZone", `${south.join(" and ")} keeps summer time in January, so sessions can't be anchored here. Turn the anchor off and write the times in your own zone.`);
  }

  if (s.sessions.length > SETTINGS_LIMITS.sessions) add("sessions", `At most ${SETTINGS_LIMITS.sessions} sessions.`);
  const ids = new Set<string>();
  const labels = new Set<string>();
  s.sessions.forEach((x, i) => {
    const where = x.label.trim() || `Session ${i + 1}`;
    label((m) => add(`session:${x.id}`, m), where, x.label);
    if (ids.has(x.id)) add(`session:${x.id}`, `${where}: its id is used twice.`);
    ids.add(x.id);
    if (labels.has(x.label.trim().toLowerCase())) add(`session:${x.id}`, `${where}: another session has this name.`);
    labels.add(x.label.trim().toLowerCase());
    if (!isClock(x.start) || !isClock(x.end)) add(`session:${x.id}`, `${where}: start and end must be times of day.`);
    else if (x.start === x.end) add(`session:${x.id}`, `${where}: it must end after it starts.`);
  });
  for (let i = 0; i < s.sessions.length; i++)
    for (let j = i + 1; j < s.sessions.length; j++) {
      const a = s.sessions[i]!;
      const b = s.sessions[j]!;
      if (isClock(a.start) && isClock(a.end) && isClock(b.start) && isClock(b.end) && a.start !== a.end && b.start !== b.end && overlaps(spans(a.start, a.end), spans(b.start, b.end)))
      {
        const message = `${a.label.trim() || `Session ${i + 1}`} and ${b.label.trim() || `Session ${j + 1}`} overlap.`;
        add(`session:${a.id}`, message);
        add(`session:${b.id}`, message);
      }
    }

  if (s.executionWindows.length > SETTINGS_LIMITS.windows) add("windows", `At most ${SETTINGS_LIMITS.windows} execution windows.`);
  const windowIds = new Set<string>();
  const windowLabels = new Set<string>();
  s.executionWindows.forEach((w, i) => {
    const where = w.label.trim() || `Window ${i + 1}`;
    label((m) => add(`window:${w.id}`, m), where, w.label);
    if (windowIds.has(w.id)) add(`window:${w.id}`, `${where}: its id is used twice.`);
    windowIds.add(w.id);
    if (windowLabels.has(w.label.trim().toLowerCase())) add(`window:${w.id}`, `${where}: another window has this name.`);
    windowLabels.add(w.label.trim().toLowerCase());
    const session = s.sessions.find((x) => x.id === w.sessionId);
    if (!session) add(`window:${w.id}`, `${where}: its session is missing.`);
    if (!isClock(w.start) || !isClock(w.end) || w.start === w.end) add(`window:${w.id}`, `${where}: start and end must be times of day, end after start.`);
    else if (session && isClock(session.start) && isClock(session.end) && session.start !== session.end && !inside(spans(w.start, w.end), spans(session.start, session.end)))
      add(`window:${w.id}`, `${where} must sit inside ${session.label.trim() || "its session"}.`);
    else if (session && minutesOf(w.start, w.end) > minutesOf(session.start, session.end)) add(`window:${w.id}`, `${where} is longer than its session.`);
  });

  for (let i = 0; i < s.executionWindows.length; i++)
    for (let j = i + 1; j < s.executionWindows.length; j++) {
      const a = s.executionWindows[i]!;
      const b = s.executionWindows[j]!;
      if ([a.start, a.end, b.start, b.end].every(isClock) && a.start !== a.end && b.start !== b.end && overlaps(spans(a.start, a.end), spans(b.start, b.end)))
      {
        const message = `${a.label.trim() || `Window ${i + 1}`} and ${b.label.trim() || `Window ${j + 1}`} overlap.`;
        add(`window:${a.id}`, message);
        add(`window:${b.id}`, message);
      }
    }

  const keys = new Set<string>();
  s.news.releases.forEach((n) => {
    const entry = newsCatalogueEntry(n.key);
    if (!entry) {
      add(`news:${n.key}`, `Unknown news release "${n.key}".`);
      return;
    }
    if (keys.has(n.key)) add(`news:${n.key}`, `${entry.label} is listed twice.`);
    keys.add(n.key);
    if (!["session", "window", "warn"].includes(n.mode)) add(`news:${n.key}`, `${entry.label}: unknown rule.`);
    if (n.mode === "window" && !(n.minutes !== null && Number.isInteger(n.minutes) && n.minutes >= 1 && n.minutes <= 240))
      add(`news:${n.key}`, `${entry.label}: the window is a whole number of minutes from 1 to 240.`);
  });
  const lead = s.news.cancelPendingMinutesBefore;
  if (lead !== null && !(Number.isInteger(lead) && lead >= 0 && lead <= 240)) add("news.cancel", "Cancel limits a whole number of minutes before, from 0 to 240.");
  const late = s.news.lateRelease;
  if (late) {
    if (!s.sessions.some((x) => x.id === late.fromSessionId)) add("news.late", "The late-release rule starts from a session you don't have.");
    const blocks = s.sessions.find((x) => x.id === late.blocksSessionId);
    if (!blocks) add("news.late", "The late-release rule blocks a session you don't have.");
    else if (!blocks.entriesAllowed) add("news.late", `The late-release rule must block a session with entries allowed, not ${blocks.label}.`);
    else {
      const from = s.sessions.find((x) => x.id === late.fromSessionId);
      if (from && blocks.start < from.start) add("news.late", `The late-release rule can't block ${blocks.label}: it is over by the time ${from.label} starts.`);
    }
  }
  return issues;
}

export const settingsProblems = (s: TradingSettings): string[] => [...new Set(settingsIssues(s).map((i) => i.message))];

/** The instrument fields `instrumentIssues` checks. */
export type InstrumentChecked = Pick<Instrument, "id" | "symbol" | "label" | "pipSize" | "pipValue"> &
  Partial<Pick<Instrument, "assetClass" | "unit" | "stepName" | "sizeStep" | "minSize" | "costs">>;

/** At most `d` decimals, as SQL reads the number (0.1 + 0.2 is not 0.3). */
const decimals = (v: number, d: number) => Number(v.toFixed(d)) === v;
/** A whole number of steps (1.5 contracts is not, with a step of 1). Compared in 10⁻⁸ units, as SQL compares numerics exactly. */
const onStep = (v: number, step: number) => Math.round(v * 1e8) % Math.round(step * 1e8) === 0;

export function instrumentIssues(instruments: readonly InstrumentChecked[]): SettingsIssue[] {
  const issues: SettingsIssue[] = [];
  if (instruments.length > SETTINGS_LIMITS.instruments) issues.push({ field: "instruments", message: `At most ${SETTINGS_LIMITS.instruments} instruments.` });
  const symbols = new Set<string>();
  instruments.forEach((i, n) => {
    const add = (part: string) => (message: string) => issues.push({ field: `instrument:${i.id}:${part}`, message });
    const where = i.symbol.trim() || `Instrument ${n + 1}`;
    const sym = i.symbol.trim();
    if (!/^[A-Za-z0-9._/-]{1,20}$/.test(sym)) add("symbol")(`${where}: a symbol is 1–${SETTINGS_LIMITS.symbol} letters, digits or . _ / -.`);
    if (symbols.has(sym.toUpperCase())) add("symbol")(`${where} is listed twice.`);
    symbols.add(sym.toUpperCase());
    label(add("label"), where, i.label);
    if (!(finite(i.pipSize) && i.pipSize > 0 && i.pipSize <= 1000)) add("pipSize")(`${where}: the pip size must be above 0.`);
    if (!(finite(i.pipValue.amount) && i.pipValue.amount > 0 && i.pipValue.amount <= 1_000_000)) add("pipValue")(`${where}: the pip value must be above 0.`);
    // V1.2 P0-2 to P0-4: the contract spec, the pip value's currency and the instrument's costs.
    if (i.assetClass !== undefined && !(ASSET_CLASSES as readonly string[]).includes(i.assetClass)) add("assetClass")(`${where}: choose an asset class.`);
    if (i.unit !== undefined && !(SIZE_UNITS as readonly string[]).includes(i.unit)) add("unit")(`${where}: choose a unit.`);
    if (i.stepName !== undefined && !(STEP_NAMES as readonly string[]).includes(i.stepName)) add("stepName")(`${where}: choose pip, tick or point.`);
    const currency = i.pipValue.currency;
    if (currency !== undefined && !/^[A-Z]{3}$/.test(currency)) add("currency")(`${where}: a currency is three capital letters, like USD.`);
    const step = i.sizeStep;
    if (step !== undefined && !(finite(step) && step >= 1e-8 && step <= 1_000_000 && decimals(step, 8))) {
      add("sizeStep")(`${where}: the size step must be from 0.00000001 to 1,000,000.`);
    } else if (i.minSize !== undefined && !(finite(i.minSize) && i.minSize >= (step ?? 0.01) && i.minSize <= 1_000_000 && decimals(i.minSize, 8) && onStep(i.minSize, step ?? 0.01))) {
      add("minSize")(`${where}: the smallest size must be a whole number of size steps, from one step to 1,000,000.`);
    }
    const c = i.costs;
    const cost = (v: number | null | undefined, max: number, d: number) => v === undefined || v === null || (finite(v) && v >= 0 && v <= max && decimals(v, d));
    if (!cost(c?.commissionPerUnit, 10_000, 4)) add("commission")(`${where}: commission per unit must be from 0 to 10,000, with at most 4 decimals.`);
    if (!cost(c?.feePerTrade, 10_000, 2)) add("fee")(`${where}: the fee per trade must be from 0 to 10,000, with at most 2 decimals.`);
    if (!cost(c?.notionalPct, 10, 4)) add("notional")(`${where}: the % of notional must be from 0 to 10, with at most 4 decimals.`);
  });
  return issues;
}

export const instrumentProblems = (instruments: readonly InstrumentChecked[]): string[] =>
  instrumentIssues(instruments).map((i) => i.message);
