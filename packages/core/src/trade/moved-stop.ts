/**
 * A likely-moved stop (premium plan D4, Ikram 17 Dec 2026): a review-only check, never a rule.
 *
 * A cTrader export lists the stop each close was made at, not the initial stop. When the stop was
 * moved toward entry before the export and stayed on the loss side, the file stop passes
 * validateStop and the trade's R explodes (the 11 Dec USD/CAD trade: $4.50 risk, +157R).
 *
 * The check asks; it never decides:
 * - Risk per trade is a maximum, never a minimum. The threshold is half of the **smallest** risk the
 *   rules allowed at entry, the discretionary cap and the drawdown cut included, so an ordinary
 *   half-risk trade is never flagged (0.25% of balance on Ikram's template).
 * - With no risk rule (or no balance to measure risk against), the fallback is under one of the
 *   instrument's own steps (pip, tick or point), never one pip across unrelated instruments.
 * - It never replaces a stop and never removes a trade from any figure; the caller asks the trader.
 */

import type { RiskSettings } from "../settings/types";
import { validateStop, type Direction } from "./stop";

/** A flag below this share of the smallest allowed risk. */
export const MOVED_STOP_SHARE = 0.5;

/**
 * The smallest risk per trade, %, that the rules allowed at entry: the lowest of Risk per trade, the
 * discretionary cap and the drawdown rule's reduced risk (each only when on), and the cap a saved
 * grade recorded for the trade. Null when no risk rule is known.
 */
export function smallestAllowedRiskPct(
  risk: Pick<RiskSettings, "maxRiskPct" | "discretionRiskPct" | "drawdown"> | null,
  gradedCapPct: number | null = null,
): number | null {
  const caps = [risk?.maxRiskPct ?? null, risk?.discretionRiskPct ?? null, risk?.drawdown?.reducedRiskPct ?? null, gradedCapPct];
  const on = caps.filter((c): c is number => c !== null && Number.isFinite(c) && c > 0);
  return on.length ? Math.min(...on) : null;
}

export interface MovedStopInput {
  readonly direction: Direction;
  readonly entry: number;
  readonly stop: number | null;
  /** Planned risk as % of the balance before the trade; null when the balance or pip value is unknown. */
  readonly riskPct: number | null;
  /** From smallestAllowedRiskPct. */
  readonly smallestAllowedPct: number | null;
  /** The instrument's own step (its pip, tick or point size). */
  readonly stepSize: number;
}

export type MovedStopCheck =
  | { readonly flag: false }
  | { readonly flag: true; readonly reason: "small-risk"; readonly riskPct: number; readonly thresholdPct: number }
  | { readonly flag: true; readonly reason: "under-one-step"; readonly steps: number };

export function likelyMovedStop(t: MovedStopInput): MovedStopCheck {
  // No usable stop is a different question ("Set initial stop"), not a moved one.
  if (t.stop === null) return { flag: false };
  const check = validateStop(t.direction, t.entry, t.stop);
  if (!check.ok) return { flag: false };
  if (t.smallestAllowedPct !== null && t.riskPct !== null && Number.isFinite(t.riskPct)) {
    const thresholdPct = t.smallestAllowedPct * MOVED_STOP_SHARE;
    return t.riskPct < thresholdPct - 1e-12 ? { flag: true, reason: "small-risk", riskPct: t.riskPct, thresholdPct } : { flag: false };
  }
  if (!(t.stepSize > 0)) return { flag: false };
  const steps = check.distance / t.stepSize;
  return steps < 1 - 1e-9 ? { flag: true, reason: "under-one-step", steps } : { flag: false };
}
