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
import { journalBy, maxLossPerDay, maxLossPerTrade, playbookMatch, scoreDay, stopLossMatch, type DayScore, type JournalCheck, type RuleOutcome, type StopInput, type TradeLossInput } from "./progress";

export const PROGRESS_RULE_KEYS = ["journal-by", "playbook-match", "stop-loss-match", "max-loss-per-trade", "max-loss-per-day"] as const;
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
}

export interface DayInput {
  readonly rules: readonly ProgressRuleSetting[];
  /** The plan's first-saved time, "HH:MM:SS" in the user's zone, or null. */
  readonly planFirstSavedAt: string | null;
  /** Closed by the user, or a past day. */
  readonly closed: boolean;
  /** Now, "HH:MM" in the user's zone, while the day is open (today). */
  readonly now?: string;
  /** The day's live trades. */
  readonly trades: readonly DayTrade[];
  /** The day's worst realised result, % of its starting balance (negative for a loss); null with no trade. */
  readonly worstRealisedPct: number | null;
  /** Your daily stop as a % (positive, e.g. 2), or null when off. */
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
    });
    outcomes["journal-by"] = journal.outcome;
  }
  if (on.has("playbook-match")) outcomes["playbook-match"] = playbookMatchDay(input.trades);
  if (on.has("stop-loss-match")) outcomes["stop-loss-match"] = stopLossMatch(input.trades);
  if (on.has("max-loss-per-trade")) outcomes["max-loss-per-trade"] = maxLossPerTrade(input.trades);
  if (on.has("max-loss-per-day")) {
    // The daily stop as a negative limit (−2% for Ikram's 2%); Q61: open for the whole unfinished day.
    outcomes["max-loss-per-day"] = maxLossPerDay(input.worstRealisedPct, input.closed, input.dailyStopPct === null ? null : -input.dailyStopPct);
  }
  return { outcomes, journal, score: scoreDay(Object.values(outcomes)) };
}
