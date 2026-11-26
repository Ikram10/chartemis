/**
 * The drawdown risk rule (risk_management.md §3; Q3 and Q82, Ikram, 23 Nov 2026).
 *
 * - Risk is cut to 0.5% at a −5% drawdown from the equity peak (exactly −5.00% counts).
 * - It returns to 1% once half of the deepest drawdown reached is recovered (exactly half counts)
 *   **and** equity is better than −5%, so −5% or worse always means 0.5%.
 * - The deepest drawdown resets at a new equity peak.
 * - Falling back to −5% after restoring, before a new peak, cuts risk again.
 *
 * Compares whole cents, so a boundary is never missed through floating-point error.
 */

import type { DrawdownRule } from "../settings/types";

/** Where risk returns to the max risk while it is cut (Ikram's: 1%). */
export interface DrawdownRestore {
  /** The drawdown level, % (negative). */
  readonly pct: number;
  /** True: reaching exactly this level restores. False: equity must be better than it. */
  readonly inclusive: boolean;
  /** The lowest equity that restores risk. Show this: a rounded % can read past the −5% line. */
  readonly equity: number;
}

export interface DrawdownRiskState {
  readonly peak: number;
  /** Current drawdown from the peak, % (0 or negative). */
  readonly drawdownPct: number;
  /** Deepest drawdown since the peak, % (0 or negative). */
  readonly deepestPct: number;
  /** Where risk returns to the max risk while it is cut; otherwise null. */
  readonly restoreAt: DrawdownRestore | null;
  /** True while the rule has cut risk: pass it to `riskCapPct`. */
  readonly reducedRisk: boolean;
}

const cents = (equity: number) => {
  if (!Number.isFinite(equity) || equity <= 0) throw new RangeError("Equity must be a positive number");
  return Math.round(equity * 100);
};

/**
 * Walks an account's equity points in time order and returns where the user's drawdown rule stands
 * after the last. (The rule is a setting; Ikram's cuts at −5% and restores at half, as above.)
 */
export function drawdownRiskState(equity: readonly number[], rule: Pick<DrawdownRule, "triggerPct" | "restoreFraction">): DrawdownRiskState {
  if (equity.length === 0) throw new RangeError("Equity path is empty");
  const { triggerPct, restoreFraction } = rule;
  const trigger = Math.abs(triggerPct);
  const keptFraction = 1 - restoreFraction;
  const atOrPastTrigger = (dropCents: number, peakCents: number) => dropCents * 100 >= trigger * peakCents;

  let peak = cents(equity[0]!);
  let deepestDrop = 0;
  let drop = 0;
  let reduced = false;

  for (const point of equity) {
    const now = cents(point);
    if (now > peak) {
      peak = now;
      deepestDrop = 0;
      reduced = false;
    }
    drop = peak - now;
    deepestDrop = Math.max(deepestDrop, drop);
    if (atOrPastTrigger(drop, peak)) reduced = true;
    else if (reduced && drop <= deepestDrop * keptFraction) reduced = false;
  }

  const pct = (d: number) => (d === 0 ? 0 : -(d / peak) * 100);
  const halfDrop = deepestDrop * keptFraction;
  // Half the deepest is short of −5% only when the deepest is shallower than −10%.
  const restoreAt: DrawdownRestore | null = !reduced
    ? null
    : atOrPastTrigger(halfDrop, peak)
      ? { pct: triggerPct, inclusive: false, equity: (peak - (Math.ceil((trigger * peak) / 100) - 1)) / 100 }
      : { pct: pct(halfDrop), inclusive: true, equity: (peak - Math.floor(halfDrop)) / 100 };

  return { peak: peak / 100, drawdownPct: pct(drop), deepestPct: pct(deepestDrop), restoreAt, reducedRisk: reduced };
}
