/**
 * The trade filter (docs/phases/phase-5.md "Filter categories"): one predicate for the Filters
 * panel, Compare groups and every report. Empty or absent fields match everything. Within a field
 * any listed value matches; across fields every field must match. Within a tag category any listed
 * value matches; every listed category must match.
 */

import type { Direction } from "../trade/stop";
import { DEFAULT_BREAKEVEN_R } from "../trade/r";
import { tradeResult, type TradeResult } from "../stats/result";
import { tagsIn, type AnalyticsTrade } from "./trade";
import { keptRules, processOutcome, type ProcessOutcome } from "../models/process-outcome";

export interface NumberRange {
  readonly min?: number;
  readonly max?: number;
}

export interface TradeFilter {
  /** Close day range, day keys, both included. */
  readonly from?: string;
  readonly to?: string;
  readonly symbols?: readonly string[];
  readonly sides?: readonly Direction[];
  /** Win / breakeven / loss on net R (±breakeven R); a trade with no R matches none. */
  readonly results?: readonly TradeResult[];
  /** true: only trades with an R; false: only trades with none. */
  readonly hasR?: boolean;
  /** false: only imported stops not yet confirmed; true: only confirmed ones. A trade with no stop matches neither. */
  readonly stopConfirmed?: boolean;
  readonly r?: NumberRange;
  readonly lots?: NumberRange;
  /** true: opened and closed on the same day (in the user's zone); false: held overnight. */
  readonly intraday?: boolean;
  /** category → values (any matches). */
  readonly tags?: Readonly<Record<string, readonly string[]>>;
  /** Model ids; null = "No model". */
  readonly models?: readonly (string | null)[];
  /**
   * Discretionary trades: "include" (default: the Dashboard and the trade log are ledgers, so every
   * trade counts), "exclude" or "only". A model's figures and Discipline leave them out on their own
   * (Q140), not through this filter.
   */
  readonly discretionary?: "include" | "exclude" | "only";
  readonly graded?: boolean;
  readonly ruleBreak?: boolean;
  readonly hardRuleMissed?: boolean;
  readonly aPlus?: boolean;
  /** Process vs outcome (Ikram, 11 Dec 2026); a trade with none never matches. */
  readonly outcomes?: readonly ProcessOutcome[];
  /** Execution stars (0036): 1–5, or "none" for a graded trade you didn't rate. An ungraded trade never matches. */
  readonly stars?: readonly (number | "none")[];
  /** 0 = Monday … 6 = Sunday, of the open time. */
  readonly weekdays?: readonly number[];
  /** Open hour, 0–23. */
  readonly hours?: readonly number[];
  /** Session labels; null = outside every session. */
  readonly sessions?: readonly (string | null)[];
  /** Execution window labels; null = outside every window. */
  readonly windows?: readonly (string | null)[];
  /** Insight keys (5E): a trade matches when it carries any of them (its own or its day's, `AnalyticsTrade.insights`). */
  readonly insights?: readonly string[];
  /** Rule ids (N05): a trade matches when its stored grade missed any of them (`AnalyticsTrade.missedRuleIds`). An ungraded trade never matches. */
  readonly rulesMissed?: readonly string[];
}

const inRange = (v: number | null, r: NumberRange | undefined) => !r || (v !== null && (r.min === undefined || v >= r.min) && (r.max === undefined || v <= r.max));
const listed = <V>(list: readonly V[] | undefined, v: V) => !list?.length || list.includes(v);

export function matchesFilter(t: AnalyticsTrade, f: TradeFilter, breakevenR: number = DEFAULT_BREAKEVEN_R): boolean {
  if (f.from !== undefined && t.day < f.from) return false;
  if (f.to !== undefined && t.day > f.to) return false;
  if (!listed(f.symbols, t.symbol)) return false;
  if (!listed(f.sides, t.direction)) return false;
  if (f.results?.length) {
    const result = tradeResult(t.r, t.breakevenR ?? breakevenR);
    if (result === null || !f.results.includes(result)) return false;
  }
  if (f.hasR !== undefined && (t.r !== null) !== f.hasR) return false;
  if (f.stopConfirmed !== undefined && t.stopConfirmed !== f.stopConfirmed) return false;
  if (!inRange(t.r, f.r)) return false;
  if (!inRange(t.lots, f.lots)) return false;
  if (f.intraday !== undefined && (t.opened.day === t.day) !== f.intraday) return false;
  if (f.tags) {
    for (const [category, values] of Object.entries(f.tags)) {
      if (!values.length) continue;
      const has = tagsIn(t, category);
      if (!values.some((v) => has.includes(v))) return false;
    }
  }
  if (!listed(f.models, t.model)) return false;
  const disc = f.discretionary ?? "include";
  if (disc === "exclude" && t.discretionary) return false;
  if (disc === "only" && !t.discretionary) return false;
  if (f.graded !== undefined && t.graded !== f.graded) return false;
  if (f.ruleBreak !== undefined && t.ruleBreak !== f.ruleBreak) return false;
  if (f.hardRuleMissed !== undefined && t.hardRuleMissed !== f.hardRuleMissed) return false;
  if (f.aPlus !== undefined && t.aPlus !== f.aPlus) return false;
  if (f.outcomes?.length) {
    const o = processOutcome(keptRules(t.letter ?? null), tradeResult(t.r, t.breakevenR ?? breakevenR));
    if (o === null || !f.outcomes.includes(o)) return false;
  }
  if (f.stars?.length) {
    if (!t.graded) return false;
    if (!f.stars.includes(t.executionStars ?? "none")) return false;
  }
  if (!listed(f.weekdays, t.opened.weekday)) return false;
  if (!listed(f.hours, t.opened.hour)) return false;
  if (!listed(f.sessions, t.session)) return false;
  if (!listed(f.windows, t.window)) return false;
  if (f.insights?.length && !f.insights.some((k) => t.insights?.includes(k))) return false;
  if (f.rulesMissed?.length && !f.rulesMissed.some((id) => t.missedRuleIds?.includes(id))) return false;
  return true;
}

export function filterTrades<T extends AnalyticsTrade>(trades: readonly T[], f: TradeFilter, breakevenR: number = DEFAULT_BREAKEVEN_R): T[] {
  return trades.filter((t) => matchesFilter(t, f, breakevenR));
}

/** True when the filter narrows nothing. */
export function isEmptyFilter(f: TradeFilter): boolean {
  return Object.entries(f).every(([k, v]) => {
    if (v === undefined) return true;
    if (k === "discretionary") return v === "include";
    if (Array.isArray(v)) return v.length === 0;
    if (k === "tags") return Object.values(v as Record<string, readonly string[]>).every((x) => !x.length);
    if (k === "r" || k === "lots") return (v as NumberRange).min === undefined && (v as NumberRange).max === undefined;
    return false;
  });
}
