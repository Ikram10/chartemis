/**
 * Health score (feature-parity "Health score"; adopted by Ikram on 29 Nov 2026, Q9 and Q12).
 *
 * Six metrics, each scored 0–100 by linear interpolation inside its bands, then weighted:
 * profit factor 25%, avg win / avg loss 20%, max drawdown 20%, win % 15%, recovery factor 10%,
 * consistency 10%. The 29 Nov fixes:
 * - max drawdown % and the consistency value are clamped to 0–100 before scoring;
 * - below 1.8, profit factor and avg win / avg loss score linearly from 0 at 1.0 to 50 at 1.8
 *   (in place of a flat 20), and 0 at 1.0 or below.
 * An axis with no data has no score and is left out of the weighted mean (never scored 0; to
 * confirm at 5B). The caller greys the score under 10 trades with R.
 */

export type HealthAxisKey = "profitFactor" | "avgWinLoss" | "maxDrawdown" | "winRate" | "recoveryFactor" | "consistency";

export const HEALTH_WEIGHTS: Readonly<Record<HealthAxisKey, number>> = {
  profitFactor: 25,
  avgWinLoss: 20,
  maxDrawdown: 20,
  winRate: 15,
  recoveryFactor: 10,
  consistency: 10,
};

export const HEALTH_AXES: readonly HealthAxisKey[] = ["profitFactor", "avgWinLoss", "maxDrawdown", "winRate", "recoveryFactor", "consistency"];

export interface HealthInputs {
  readonly profitFactor: number | null;
  readonly avgWinLoss: number | null;
  /** The max realised drawdown as a percentage of peak equity, either sign (its size is used). */
  readonly maxDrawdownPct: number | null;
  readonly winRatePct: number | null;
  readonly recoveryFactor: number | null;
  /** The consistency value (`consistencyPct`). */
  readonly consistencyPct: number | null;
}

/** [from, to, score at from, score at to]: a value in [from, to) scores linearly between them. */
type Band = readonly [number, number, number, number];

/** Profit factor and avg win / avg loss (feature-parity table; below 1.8 fixed on 29 Nov). */
const RATIO_BANDS: readonly Band[] = [
  [2.4, 2.6, 90, 99],
  [2.2, 2.4, 80, 89],
  [2.0, 2.2, 70, 79],
  [1.9, 2.0, 60, 69],
  [1.8, 1.9, 50, 59],
  [1.0, 1.8, 0, 50],
];

const RECOVERY_BANDS: readonly Band[] = [
  [3.0, 3.5, 70, 89],
  [2.5, 3.0, 60, 69],
  [2.0, 2.5, 50, 59],
  [1.5, 2.0, 30, 49],
  [1.0, 1.5, 1, 29],
];

function banded(value: number, top: number, bands: readonly Band[]): number {
  if (value >= top) return 100;
  for (const [from, to, s0, s1] of bands) {
    if (value >= from && value < to) return s0 + ((value - from) / (to - from)) * (s1 - s0);
  }
  return 0;
}

const clamp = (v: number) => Math.min(100, Math.max(0, v));

export function healthAxisScore(key: HealthAxisKey, value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  switch (key) {
    case "profitFactor":
    case "avgWinLoss":
      return banded(value, 2.6, RATIO_BANDS);
    case "maxDrawdown":
      return 100 - clamp(Math.abs(value));
    case "winRate":
      return Math.min(100, (Math.max(0, value) / 60) * 100);
    case "recoveryFactor":
      return banded(value, 3.5, RECOVERY_BANDS);
    case "consistency":
      return 100 - clamp(value);
  }
}

export interface HealthAxis {
  readonly key: HealthAxisKey;
  readonly value: number | null;
  readonly score: number | null;
  readonly weight: number;
}

export interface HealthScore {
  /** 0–100 over the axes with a score; null with none. */
  readonly score: number | null;
  readonly axes: readonly HealthAxis[];
}

export function healthScore(inputs: HealthInputs): HealthScore {
  const values: Record<HealthAxisKey, number | null> = {
    profitFactor: inputs.profitFactor,
    avgWinLoss: inputs.avgWinLoss,
    maxDrawdown: inputs.maxDrawdownPct,
    winRate: inputs.winRatePct,
    recoveryFactor: inputs.recoveryFactor,
    consistency: inputs.consistencyPct,
  };
  const axes = HEALTH_AXES.map((key): HealthAxis => ({ key, value: values[key], score: healthAxisScore(key, values[key]), weight: HEALTH_WEIGHTS[key] }));
  const scored = axes.filter((a): a is HealthAxis & { score: number } => a.score !== null);
  const weight = scored.reduce((s, a) => s + a.weight, 0);
  return { score: weight ? scored.reduce((s, a) => s + a.score * a.weight, 0) / weight : null, axes };
}

/**
 * Consistency (feature-parity "Metric definitions"): 0 if the average profit is below 0, else
 * σ(profits) ÷ total profit, as a percentage. `profits` are the trading days' net money. Null with
 * no day, or a total of exactly 0. The "0 when the average is below 0" case scores 100 on the
 * axis, as the definition reads (Q153).
 */
export function consistencyPct(profits: readonly number[]): number | null {
  if (!profits.length) return null;
  const total = profits.reduce((a, b) => a + b, 0);
  if (total / profits.length < 0) return 0;
  if (total === 0) return null;
  const mean = total / profits.length;
  const sd = Math.sqrt(profits.reduce((s, p) => s + (p - mean) ** 2, 0) / profits.length);
  return (sd / total) * 100;
}
