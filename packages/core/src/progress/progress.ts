/**
 * Progress Tracker rules and scoring (master-plan §4 seeds; Ikram, 21 Nov 2026).
 *
 * - Journal by 07:00: the day's plan finished at or before the limit. Days without a recorded
 *   plan time are "not-recorded" and left out of scores and follow rates.
 * - Playbook match: every trade of the day has a model.
 * - Stop-loss match: every trade has a usable stop (validateStop).
 * - Max loss per trade: the loss is no bigger than the trade's planned risk plus its own
 *   commission and swap, so a full stop passes and a widened stop or slippage fails.
 * - Max loss per day: the day's worst realised result stays within the daily stop
 *   (risk_management.md §3, RULES.risk.dailyStopPct); "open" until the day is closed.
 * - Trade rules are "not-applicable" on a day with no trade.
 * - Day score = met ÷ decided; perfect day = every decided rule met. Streak = consecutive
 *   perfect days; a day with nothing decided is skipped (neither extends nor breaks it).
 */

import { RULES } from "../config/rules";
import { validateStop, type Direction } from "../trade/stop";

export type RuleOutcome = "met" | "missed" | "open" | "not-applicable" | "not-recorded";

const minutesOf = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) throw new RangeError(`not a time: ${hhmm}`);
  return Number(m[1]) * 60 + Number(m[2]);
};

/** Plan finished at or before the limit (UK wall clock, "HH:MM"). null = no time recorded. */
export function journalBy(planDoneAt: string | null, limit = "07:00"): RuleOutcome {
  if (planDoneAt === null) return "not-recorded";
  return minutesOf(planDoneAt) <= minutesOf(limit) ? "met" : "missed";
}

/** Every trade carries a model. */
export function playbookMatch(trades: readonly { readonly model: string | null }[]): RuleOutcome {
  if (!trades.length) return "not-applicable";
  return trades.every((t) => t.model !== null && t.model !== "") ? "met" : "missed";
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
  /** Costs as positive amounts. */
  readonly commission: number;
  readonly swap: number;
}

const EPS = 1e-9;

/** One trade: loss ≤ planned risk + its own costs. A trade with no stop has no planned risk, so it misses. */
export function tradeWithinMaxLoss(t: TradeLossInput): boolean {
  // Costs are positive charges (as in computeR); a signed cTrader value must be converted first.
  if (t.commission < 0 || t.swap < 0) throw new RangeError("commission and swap must be positive costs");
  if (t.risk === null) return false;
  return t.net >= -(t.risk + t.commission + t.swap) - EPS;
}

export function maxLossPerTrade(trades: readonly TradeLossInput[]): RuleOutcome {
  if (!trades.length) return "not-applicable";
  return trades.every(tradeWithinMaxLoss) ? "met" : "missed";
}

/**
 * The day's worst realised result as a % of the day's starting balance (negative for a loss),
 * against the daily stop. "open" while the day is still being traded.
 */
export function maxLossPerDay(worstRealisedPct: number | null, dayClosed: boolean, limitPct: number = RULES.risk.dailyStopPct.value): RuleOutcome {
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
  /** Every decided rule met; null when nothing was decided. */
  readonly perfect: boolean | null;
}

export function scoreDay(outcomes: readonly RuleOutcome[]): DayScore {
  const met = outcomes.filter((o) => o === "met").length;
  const missed = outcomes.filter((o) => o === "missed").length;
  const open = outcomes.filter((o) => o === "open").length;
  const decided = met + missed;
  return { met, missed, open, decided, score: decided ? met / decided : null, perfect: decided ? missed === 0 : null };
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

/** Met ÷ decided over a rule's outcomes; null when never decided. */
export function followRate(outcomes: readonly RuleOutcome[]): { readonly met: number; readonly decided: number; readonly rate: number | null } {
  const { met, decided, score } = scoreDay(outcomes);
  return { met, decided, rate: score };
}
