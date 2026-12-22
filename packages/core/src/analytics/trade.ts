/**
 * The trade every analytics function reads (Phase 5, docs/phases/phase-5.md).
 *
 * A closed live trade as core stats read it (`StatTrade`, nullable R), plus what reports group and
 * filter by. Day keys are `YYYY-MM-DD` in the user's own time zone, worked out by the caller:
 * `day` is the day the trade **closed** (feature-parity "closed trades on close day"; Q126 open),
 * `opened` the day, weekday and hour it opened.
 */

import type { StatAmount, StatTrade } from "../stats/period";
import type { LetterGrade } from "../models/letter";

export interface TagRef {
  /** The tag category's id (or key). */
  readonly category: string;
  /** The tag's value as shown. */
  readonly value: string;
}

/**
 * Money figures over these trades add their money together, so they assume one currency: a caller
 * with accounts in different currencies shows none (Q93), as `kpiFigures` does. R and pips always add.
 */
export interface AnalyticsTrade extends StatTrade {
  readonly id: string;
  /** The instrument as shown ("EUR/USD"). */
  readonly symbol: string;
  /** Close day, `YYYY-MM-DD` in the user's zone. */
  readonly day: string;
  /** Open time in the user's zone: day key, weekday (0 = Monday … 6 = Sunday) and hour (0–23). */
  readonly opened: { readonly day: string; readonly weekday: number; readonly hour: number; readonly minute: number };
  /** Model id or name; null for a trade with no model. */
  readonly model: string | null;
  readonly discretionary: boolean;
  /** Derived session and execution window labels; null outside every one (4B-ii note). */
  readonly session: string | null;
  readonly window: string | null;
  readonly tags: readonly TagRef[];
  /** Graded (reviewed) against its model. */
  readonly graded: boolean;
  /** The stored verdict is "Rule break" (Q18, Q120). */
  readonly ruleBreak: boolean;
  /** A hard rule was missed (automatic fail). */
  readonly hardRuleMissed: boolean;
  /** The stored grade earned A+. */
  readonly aPlus: boolean;
  /** The stored grade's class (A+, A, B, ✕ = rule break): no longer shown as a letter (Ikram, 11 Dec 2026), it gives the process-vs-outcome result. Null or absent when not graded. */
  readonly letter?: LetterGrade | null;
  /** The stored score: sections (or rules) kept of those that applied; absent or null when not graded. */
  readonly score?: { readonly passed: number; readonly total: number } | null;
  /** Your own 1–5 execution rating from the stored grade (0036); null or absent when not rated. */
  readonly executionStars?: number | null;
  /** Insight keys on the trade, its own and its close day's (5E); absent when not computed. */
  readonly insights?: readonly string[];
  /** Ids of the rules its stored grade marked missed (from the grade's snapshot, N05); absent when not graded or not read. */
  readonly missedRuleIds?: readonly string[];
  /** False: an imported stop read from a closing row that you haven't confirmed (0037); true: yours or the broker's; null or absent with no stop, or not read. */
  readonly stopConfirmed?: boolean | null;
}

/** The trade's net as an amount for sums (a trade with no R adds 0 to the R sum; never average it). */
export const netOf = (t: StatTrade): StatAmount => ({ r: t.r ?? 0, money: t.net, pips: t.pips });

export const tagsIn = (t: AnalyticsTrade, category: string): string[] => t.tags.filter((x) => x.category === category).map((x) => x.value);

/** Mean of the R of the trades that have one; null with none. */
export function meanR(trades: readonly StatTrade[]): number | null {
  const known = trades.flatMap((t) => (t.r === null ? [] : [t.r]));
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
}
