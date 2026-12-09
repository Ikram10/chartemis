/**
 * Progress Tracker rules and scoring (master-plan §4 seeds; Ikram, 21 Nov 2026).
 *
 * - Journal by 07:00 (lenient, Ikram 22 Nov 2026, Q72): see journalBy. Days whose plan times were
 *   never recorded are "not-recorded" and left out of scores and follow rates.
 * - Playbook match: every trade of the day has a model.
 * - Stop-loss match: every trade has a usable stop (validateStop).
 * - Max loss per trade (Q59, Q60): the planned risk is within the risk cap (riskCapPct) and the
 *   loss is no bigger than that planned risk plus the trade's own commission and swap. A full stop
 *   passes; a widened stop, slippage or an oversized position fails. A trade with no stop has no
 *   planned risk, so this rule does not apply to it (Stop-loss match already misses it).
 * - Max loss per day: the day's worst realised result stays within the daily stop
 *   (the user's `risk.dailyStopPct`; Ikram's is −2%, risk_management.md §3); "open" until the day is closed.
 * - Day closed (Reflect, audit P1-3): see dayClosed.
 * - Trade rules are "not-applicable" on a day with no trade; Max loss per day stays "open" for
 *   the whole of an unfinished day (Q61).
 * - Day score = met ÷ decided; perfect day = every decided rule met, once no rule is open (Q62).
 *   Streak = consecutive perfect days; a day with nothing decided, or still open, is skipped.
 */

import type { RiskSettings } from "../settings/types";
import { validateStop, type Direction } from "../trade/stop";

export type RuleOutcome = "met" | "missed" | "open" | "not-applicable" | "not-recorded";

/** Seconds since midnight from "HH:MM" or "HH:MM:SS", so the plan-versus-first-entry boundary is exact to the second. */
const minutesOf = (time: string) => {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time);
  if (!m) throw new RangeError(`not a time: ${time}`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0);
};

export interface JournalInput {
  /**
   * The plan's FIRST-saved time (never the last edit), "HH:MM:SS" or "HH:MM"; null = no plan saved.
   * Every time here is a wall time in the user's own zone (core `clockIn` / `toWallTime`), never UK
   * by default (Phase 4A).
   */
  readonly planFirstSavedAt: string | null;
  /** The day's first entry (earliest trade open), same zone; null = no trade. */
  readonly firstEntryAt: string | null;
  /** The day has ended (Finish my day, or a past day). */
  readonly dayClosed: boolean;
  /** Now, "HH:MM" in the same zone, required while the day is open. */
  readonly now?: string;
  /** The rule's limit, "HH:MM" in the same zone (the user's rule; Ikram's template is 07:00). */
  readonly limit: string;
  /** False for a past day whose plan times were never recorded. */
  readonly recorded?: boolean;
}

export interface JournalCheck {
  readonly outcome: RuleOutcome;
  /** A pass with the plan first saved after the limit but before the first entry. Counts as a pass. */
  readonly late: boolean;
  /** While open: due by the limit, or (after it) due before the first entry. */
  readonly due: "before-limit" | "before-first-entry" | null;
}

/**
 * Journal by 07:00, lenient (Ikram, 22 Nov 2026, Q72):
 * - plan first saved by the limit: pass, on time;
 * - first saved after the limit but no later than the first entry (or with no entry): pass, late;
 * - first saved after the first entry, or a trade opened with no plan: miss;
 * - no plan and no entry yet: open (due by the limit, then due before the first entry);
 * - no plan and no trade by day close: skipped (not applicable).
 * Late counts as a pass for the follow rate and perfect days.
 */
export function journalBy(input: JournalInput): JournalCheck {
  const { planFirstSavedAt: plan, firstEntryAt: entry, dayClosed, now, limit, recorded = true } = input;
  if (!recorded) return { outcome: "not-recorded", late: false, due: null };
  if (!dayClosed && now === undefined) throw new RangeError("journalBy needs `now` while the day is open");
  if (plan !== null) {
    if (minutesOf(plan) <= minutesOf(limit)) return { outcome: "met", late: false, due: null };
    if (entry !== null) return minutesOf(plan) > minutesOf(entry) ? { outcome: "missed", late: false, due: null } : { outcome: "met", late: true, due: null };
    // A late plan with no trade yet: a trade imported later could still predate it, so the result waits
    // for the first entry or the day's close.
    return dayClosed ? { outcome: "met", late: true, due: null } : { outcome: "open", late: false, due: "before-first-entry" };
  }
  if (entry !== null) return { outcome: "missed", late: false, due: null };
  if (dayClosed) return { outcome: "not-applicable", late: false, due: null };
  return { outcome: "open", late: false, due: minutesOf(now!) <= minutesOf(limit) ? "before-limit" : "before-first-entry" };
}

/**
 * Day closed, the Reflect rule (audit P1-3; Ikram, 9 Dec 2026): you closed the day in your journal
 * (Today → Close). Met once closed, whatever else happened. While the day is open it is open. A past
 * day you traded or planned on and never closed misses; a past day with neither is not applicable
 * (nothing to close). Before your journal start (Q142) it is "not recorded".
 */
export function dayClosed(input: {
  readonly journaled: boolean;
  /** The day has ended (a past day). Today stays open until you close it. */
  readonly dayOver: boolean;
  readonly traded: boolean;
  readonly planned: boolean;
  readonly recorded?: boolean;
}): RuleOutcome {
  if (input.journaled) return "met";
  if (input.recorded === false) return "not-recorded";
  if (!input.dayOver) return "open";
  return input.traded || input.planned ? "missed" : "not-applicable";
}

/**
 * Every trade followed a model: it names one and is not discretionary. A discretionary trade misses
 * even when it names the model it partly follows (Q63; Q113, Ikram, 26 Nov 2026).
 */
export function playbookMatch(trades: readonly { readonly model: string | null; readonly discretionary?: boolean }[]): RuleOutcome {
  if (!trades.length) return "not-applicable";
  return trades.every((t) => t.model !== null && t.model !== "" && !t.discretionary) ? "met" : "missed";
}

export interface StopInput {
  readonly direction: Direction;
  readonly entry: number;
  readonly stop: number | null;
}

/** Every trade has a stop on the loss side of entry. */
export function stopLossMatch(trades: readonly StopInput[]): RuleOutcome {
  if (!trades.length) return "not-applicable";
  return trades.every((t) => validateStop(t.direction, t.entry, t.stop).ok) ? "met" : "missed";
}

export interface TradeLossInput {
  /** Net result in account currency, after commission and swap. */
  readonly net: number;
  /** Planned risk in account currency (stop distance × lots × pip value). null when the trade has no usable stop. */
  readonly risk: number | null;
  /** Commission as a positive amount; swap signed (a charge positive, a credit negative, Q122). */
  readonly commission: number;
  readonly swap: number;
  /** Planned risk as % of the balance before the trade; null when the trade has no usable stop. */
  readonly riskPct: number | null;
  /** The risk cap that applied to the trade, % (riskCapPct); null when the user has no risk cap. */
  readonly capPct: number | null;
}

/**
 * The risk cap per trade, %, from the user's risk settings: the discretion cap on a discretionary
 * trade, the drawdown rule's reduced risk while it has cut risk, otherwise the max risk. The lower
 * of the caps that apply wins; a rule that is off doesn't apply. Null when no cap applies.
 * (Ikram's: 1%, 0.5% for discretion, 0.5% after −5%; risk_management §1 and §3.)
 */
export function riskCapPct(
  { discretion, reducedRisk }: { readonly discretion: boolean; readonly reducedRisk: boolean },
  risk: Pick<RiskSettings, "maxRiskPct" | "discretionRiskPct" | "drawdown">,
): number | null {
  const caps = [risk.maxRiskPct, discretion ? risk.discretionRiskPct : null, reducedRisk ? (risk.drawdown?.reducedRiskPct ?? null) : null];
  const on = caps.filter((c): c is number => c !== null);
  return on.length ? Math.min(...on) : null;
}

const EPS = 1e-9;

/**
 * One trade: planned risk within the cap and loss ≤ planned risk + its own costs. null = the rule
 * does not apply (no usable stop, so no planned risk). Contract: `risk` is null exactly when the
 * stop fails validateStop (as computeR reports it), so a trade is never counted by both this rule
 * and Stop-loss match (Q60). A trade with a risk must also carry its risk %.
 */
export function tradeWithinMaxLoss(t: TradeLossInput): boolean | null {
  // Commission is a positive charge (as in computeR). Swap is signed (Q122): a credit is negative, so
  // the allowance shrinks by it, exactly as the trade's net grew by it.
  if (t.commission < 0) throw new RangeError("commission must be a positive cost");
  if (t.risk === null) return null;
  if (t.riskPct === null) throw new RangeError("a trade with a planned risk needs its risk % to check the cap");
  if (t.capPct !== null && t.riskPct > t.capPct + EPS) return false;
  return t.net >= -(t.risk + t.commission + t.swap) - EPS;
}

export function maxLossPerTrade(trades: readonly TradeLossInput[]): RuleOutcome {
  const checked = trades.map(tradeWithinMaxLoss).filter((v): v is boolean => v !== null);
  if (!checked.length) return "not-applicable";
  return checked.every(Boolean) ? "met" : "missed";
}

/**
 * The day's worst realised result as a % of the day's starting balance (negative for a loss),
 * against the daily stop. "open" while the day is still being traded.
 */
export function maxLossPerDay(worstRealisedPct: number | null, dayClosed: boolean, limitPct: number | null): RuleOutcome {
  if (limitPct === null) return "not-applicable";
  if (!dayClosed) return "open";
  if (worstRealisedPct === null) return "not-applicable";
  return worstRealisedPct >= limitPct - EPS ? "met" : "missed";
}

export interface DayScore {
  readonly met: number;
  readonly missed: number;
  readonly open: number;
  /** Met + missed. */
  readonly decided: number;
  /** met ÷ decided, 0–1; null when nothing was decided. */
  readonly score: number | null;
  /** Every decided rule met; null when nothing was decided or a rule is still open (the day is unfinished). */
  readonly perfect: boolean | null;
}

export function scoreDay(outcomes: readonly RuleOutcome[]): DayScore {
  const met = outcomes.filter((o) => o === "met").length;
  const missed = outcomes.filter((o) => o === "missed").length;
  const open = outcomes.filter((o) => o === "open").length;
  const decided = met + missed;
  return { met, missed, open, decided, score: decided ? met / decided : null, perfect: decided && !open ? missed === 0 : null };
}

/**
 * Current and best run of `true` values in date order. `null` (nothing decided) is skipped. The
 * current run is the one that reaches the last decided day.
 */
export function streaks(values: readonly (boolean | null)[]): { readonly current: number; readonly best: number } {
  let run = 0;
  let best = 0;
  for (const v of values) {
    if (v === null) continue;
    run = v ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current: run, best };
}

/** One day as the discipline streak reads it (audit P2-1; Ikram, 9 Dec 2026). */
export interface DisciplineDay {
  /** You closed the day in your journal (Today → Close). */
  readonly journaled: boolean;
  /** At least one live trade opened that day. */
  readonly traded: boolean;
  /** The day's Progress result: every decided rule met, or null when nothing was decided. */
  readonly perfect: boolean | null;
  /** Today, not closed yet: neither extends nor breaks the streak (Q61, Q62). */
  readonly open: boolean;
}

/**
 * Whether a day keeps the discipline streak going: true extends it, false breaks it, null skips it.
 * A journaled day within the rules extends it, a no-trade day included. A day with a missed rule,
 * or a trading day left unjournaled, breaks it. A no-trade day you didn't journal is skipped.
 */
export function disciplineDay(day: DisciplineDay): boolean | null {
  if (day.open) return null;
  if (day.perfect === false) return false;
  if (day.journaled) return true;
  return day.traded ? false : null;
}

/** The one streak (merges the perfect-day and journaling streaks): consecutive days that keep it going. */
export function disciplineStreak(days: readonly DisciplineDay[]): { readonly current: number; readonly best: number } {
  return streaks(days.map(disciplineDay));
}

/** The quiet marks a streak can reach (audit P2-1): a small laurel at each. */
export const DISCIPLINE_MARKS = [5, 10, 25, 50] as const;

/** The highest mark a run has reached, or null below the first. */
export function disciplineMark(run: number): (typeof DISCIPLINE_MARKS)[number] | null {
  let mark: (typeof DISCIPLINE_MARKS)[number] | null = null;
  for (const m of DISCIPLINE_MARKS) if (run >= m) mark = m;
  return mark;
}

/** Met ÷ decided over a rule's outcomes; null when never decided. */
export function followRate(outcomes: readonly RuleOutcome[]): { readonly met: number; readonly decided: number; readonly rate: number | null } {
  const { met, decided, score } = scoreDay(outcomes);
  return { met, decided, rate: score };
}
