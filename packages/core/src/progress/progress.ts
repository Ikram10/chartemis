/**
 * Progress Tracker rules and scoring (master-plan §4 seeds; Ikram, 21 Nov 2026).
 *
 * - Journal by 07:00: the day's plan finished at or before the limit. Days without a recorded
 *   plan time are "not-recorded" and left out of scores and follow rates.
 * - Playbook match: every trade of the day has a model.
 * - Stop-loss match: every trade has a usable stop (validateStop).
 * - Max loss per trade (Q59, Q60): the planned risk is within the risk cap (riskCapPct) and the
 *   loss is no bigger than that planned risk plus the trade's own commission and swap. A full stop
 *   passes; a widened stop, slippage or an oversized position fails. A trade with no stop has no
 *   planned risk, so this rule does not apply to it (Stop-loss match already misses it).
 * - Max loss per day: the day's worst realised result stays within the daily stop
 *   (risk_management.md §3, RULES.risk.dailyStopPct); "open" until the day is closed.
 * - Trade rules are "not-applicable" on a day with no trade; Max loss per day stays "open" for
 *   the whole of an unfinished day (Q61).
 * - Day score = met ÷ decided; perfect day = every decided rule met, once no rule is open (Q62).
 *   Streak = consecutive perfect days; a day with nothing decided, or still open, is skipped.
 */

import { RULES } from "../config/rules";
import { validateStop, type Direction } from "../trade/stop";

export type RuleOutcome = "met" | "missed" | "open" | "not-applicable" | "not-recorded";

const minutesOf = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) throw new RangeError(`not a time: ${hhmm}`);
  return Number(m[1]) * 60 + Number(m[2]);
};

/**
 * Plan finished at or before the limit (UK wall clock, "HH:MM"). With no plan time: on today (`now`
 * given) it is "open" before the limit and "missed" after it; on a past day with nothing recorded it
 * is "not-recorded".
 */
export function journalBy(planDoneAt: string | null, limit = "07:00", now?: string): RuleOutcome {
  if (planDoneAt === null) {
    if (now === undefined) return "not-recorded";
    return minutesOf(now) <= minutesOf(limit) ? "open" : "missed";
  }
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
  /** Planned risk as % of the balance before the trade; null when the trade has no usable stop. */
  readonly riskPct: number | null;
  /** The risk cap that applied to the trade, % (riskCapPct). */
  readonly capPct: number;
}

/**
 * The risk cap per trade, %: 1% (risk_management §1), 0.5% for a discretion trade (§1), and
 * 0.5% while the drawdown rule has cut risk (§3).
 */
export function riskCapPct({ discretion, reducedRisk }: { readonly discretion: boolean; readonly reducedRisk: boolean }): number {
  if (discretion) return RULES.risk.discretionRiskPct.value;
  if (reducedRisk) return RULES.risk.drawdown.value.reducedRiskPct;
  return RULES.risk.maxRiskPct.value;
}

const EPS = 1e-9;

/**
 * One trade: planned risk within the cap and loss ≤ planned risk + its own costs. null = the rule
 * does not apply (no usable stop, so no planned risk). Contract: `risk` is null exactly when the
 * stop fails validateStop (as computeR reports it), so a trade is never counted by both this rule
 * and Stop-loss match (Q60). A trade with a risk must also carry its risk %.
 */
export function tradeWithinMaxLoss(t: TradeLossInput): boolean | null {
  // Costs are positive charges (as in computeR); a signed cTrader value must be converted first.
  if (t.commission < 0 || t.swap < 0) throw new RangeError("commission and swap must be positive costs");
  if (t.risk === null) return null;
  if (t.riskPct === null) throw new RangeError("a trade with a planned risk needs its risk % to check the cap");
  if (t.riskPct > t.capPct + EPS) return false;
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

/** Met ÷ decided over a rule's outcomes; null when never decided. */
export function followRate(outcomes: readonly RuleOutcome[]): { readonly met: number; readonly decided: number; readonly rate: number | null } {
  const { met, decided, score } = scoreDay(outcomes);
  return { met, decided, rate: score };
}
