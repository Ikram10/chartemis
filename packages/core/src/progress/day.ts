/**
 * One day's Progress Tracker results (Phase 4D-i), worked out on read from the day journal, that
 * day's live trades and the user's settings (Ikram, 27 Nov 2026: results are never stored). Runs
 * the existing evaluators in `progress.ts`, so the lab and the app score a day the same way.
 *
 * - A rule turned off is not scored at all.
 * - A day is closed when the user closed it, or once it is in the past (a day can't stay open).
 * - Playbook match (4C note): an imported trade still waiting for its model keeps the rule "open",
 *   never "missed"; a discretionary trade still misses it (Q113).
 */
import { dayClosed, journalBy, maxLossPerDay, maxLossPerTrade, playbookMatch, scoreDay, stopLossMatch, type DayScore, type JournalCheck, type RuleOutcome, type StopInput, type TradeLossInput } from "./progress";

export const PROGRESS_RULE_KEYS = ["journal-by", "playbook-match", "stop-loss-match", "max-loss-per-trade", "max-loss-per-day", "day-closed"] as const;
export type ProgressRuleKey = (typeof PROGRESS_RULE_KEYS)[number];

export interface ProgressRuleSetting {
  readonly key: ProgressRuleKey;
  readonly enabled: boolean;
  /** Journal by's time, "HH:MM" in the user's zone. */
  readonly limitTime: string | null;
}

export interface DayTrade extends StopInput, TradeLossInput {
  /** Open time, "HH:MM:SS" wall clock in the user's zone. */
  readonly openedAt: string;
  readonly model: string | null;
  readonly discretionary: boolean;
  /** An imported trade still waiting for its model (graded in 4C sets it): Playbook match stays open. */
  readonly awaitingModel: boolean;
  /**
   * The risk can't be checked yet: a stop but no pip value in the account's currency (Q115), or no
   * known balance before the trade. Max loss per trade stays open for the day, never passed at 0%.
   */
  readonly riskUnchecked?: boolean;
}

export interface DayInput {
  readonly rules: readonly ProgressRuleSetting[];
  /** The plan's first-saved time, "HH:MM:SS" in the user's zone, or null. */
  readonly planFirstSavedAt: string | null;
  /**
   * False before the user's journal start (Q142, Ikram 27 Nov): Journal by is "not recorded" and
   * left out of the day's score, so a new account doesn't start with weeks of missed plans.
   */
  readonly journalRecorded?: boolean;
  /** Closed by the user, or a past day. */
  readonly closed: boolean;
  /** You closed the day in your journal (Today → Close): Day closed (audit P1-3). Absent = only a past day counts as closed by you. */
  readonly journaled?: boolean;
  /** A past day (today is never over, even once closed). Defaults to `closed`. */
  readonly dayOver?: boolean;
  /** Now, "HH:MM" in the user's zone, while the day is open (today). */
  readonly now?: string;
  /** The day's live trades. */
  readonly trades: readonly DayTrade[];
  /** The day's worst realised result, % of its starting balance (negative for a loss); null with no trade. */
  readonly worstRealisedPct: number | null;
  /** Your daily stop, % of the day's start, negative as settings store it (−2 for Ikram's), or null when off. */
  readonly dailyStopPct: number | null;
}

export interface DayChecks {
  readonly outcomes: Readonly<Partial<Record<ProgressRuleKey, RuleOutcome>>>;
  readonly journal: JournalCheck | null;
  readonly score: DayScore;
}

/** Playbook match with the 4C rule: an imported trade waiting for its model keeps it open. */
export function playbookMatchDay(trades: readonly Pick<DayTrade, "model" | "discretionary" | "awaitingModel">[]): RuleOutcome {
  const decided = trades.filter((t) => !t.awaitingModel);
  const outcome = decided.length ? playbookMatch(decided) : "not-applicable";
  if (outcome === "missed") return "missed";
  return trades.some((t) => t.awaitingModel) ? "open" : outcome;
}

export function dayChecks(input: DayInput): DayChecks {
  const on = new Map(input.rules.filter((r) => r.enabled).map((r) => [r.key, r]));
  const outcomes: Partial<Record<ProgressRuleKey, RuleOutcome>> = {};
  let journal: JournalCheck | null = null;
  const journalRule = on.get("journal-by");
  if (journalRule?.limitTime) {
    const firstEntry = input.trades.length ? [...input.trades].map((t) => t.openedAt).sort()[0]! : null;
    journal = journalBy({
      planFirstSavedAt: input.planFirstSavedAt,
      firstEntryAt: firstEntry,
      dayClosed: input.closed,
      ...(input.closed ? {} : { now: input.now }),
      limit: journalRule.limitTime,
      ...(input.journalRecorded === false ? { recorded: false } : {}),
    });
    outcomes["journal-by"] = journal.outcome;
  }
  if (on.has("playbook-match")) outcomes["playbook-match"] = playbookMatchDay(input.trades);
  if (on.has("stop-loss-match")) outcomes["stop-loss-match"] = stopLossMatch(input.trades);
  if (on.has("max-loss-per-trade")) {
    const checked = maxLossPerTrade(input.trades.filter((t) => !t.riskUnchecked));
    outcomes["max-loss-per-trade"] = checked !== "missed" && input.trades.some((t) => t.riskUnchecked) ? "open" : checked;
  }
  if (on.has("max-loss-per-day")) {
    // The stop is stored negative (settings: −2); Q61: open for the whole unfinished day.
    outcomes["max-loss-per-day"] = maxLossPerDay(input.worstRealisedPct, input.closed, input.dailyStopPct === null ? null : -Math.abs(input.dailyStopPct));
  }
  if (on.has("day-closed")) {
    outcomes["day-closed"] = dayClosed({
      journaled: input.journaled ?? false,
      dayOver: input.dayOver ?? input.closed,
      traded: input.trades.length > 0,
      planned: input.planFirstSavedAt !== null,
      ...(input.journalRecorded === false ? { recorded: false } : {}),
    });
  }
  const score = scoreDay(Object.values(outcomes));
  // Q61/Q62: an unfinished day neither extends nor breaks a streak, even with no rule left open.
  return { outcomes, journal, score: input.closed ? score : { ...score, perfect: null } };
}
