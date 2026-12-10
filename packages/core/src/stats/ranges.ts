/**
 * Likely ranges (V1.2 P2, Ikram 7 Dec 2026; feature-parity "Likely range"): where the true figure
 * probably sits if the same rules were traded on, at 95%. Shown only from 10 trades with R.
 */

/** z for a two-sided 95% range. */
const Z95 = 1.959963984540054;

export interface Range {
  readonly lo: number;
  readonly hi: number;
}

/**
 * Wilson score interval for `k` successes in `n` (a proportion 0–1); null with n = 0. Unlike the
 * plain ±z·√(p(1−p)/n), it stays inside 0–1 and doesn't collapse at 0 or n wins.
 */
export function wilsonRange(k: number, n: number, z: number = Z95): Range | null {
  if (!Number.isInteger(k) || !Number.isInteger(n) || n <= 0 || k < 0 || k > n) return null;
  const p = k / n;
  const z2 = z * z;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  // At no wins or all wins the bound is exactly 0 or 1 (float error would leave 0.9999…).
  return { lo: k === 0 ? 0 : Math.max(0, centre - half), hi: k === n ? 1 : Math.min(1, centre + half) };
}

/** Student's t, two-sided 95%, at n − 1 degrees of freedom for 2–30 values; from 31 values the normal 1.96. */
const T95 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045];
export const t95 = (n: number): number => T95[n - 2] ?? Z95;

/**
 * The mean ± t × sample standard deviation ÷ √n (t at n − 1 degrees of freedom, 95%; 1.96 from 31
 * values), so a small sample's range isn't drawn too narrow. Null under 2 values or with any value not
 * finite. `z` overrides the multiplier.
 */
export function meanRange(values: readonly number[], z?: number): Range | null {
  const n = values.length;
  if (n < 2 || values.some((v) => !Number.isFinite(v))) return null;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1));
  const half = ((z ?? t95(n)) * sd) / Math.sqrt(n);
  return { lo: mean - half, hi: mean + half };
}

/**
 * The likely range of a difference of two means, `a` − `b` (Welch's standard error, 95%): the mean
 * difference ± t × √(sa²/na + sb²/nb), with t at the smaller side's n − 1 degrees of freedom (on the
 * safe, wider side of Welch's own). Null under 2 values on either side or with any value not finite.
 */
export function meanDiffRange(a: readonly number[], b: readonly number[]): Range | null {
  const na = a.length;
  const nb = b.length;
  if (na < 2 || nb < 2 || a.some((v) => !Number.isFinite(v)) || b.some((v) => !Number.isFinite(v))) return null;
  const mean = (xs: readonly number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;
  const variance = (xs: readonly number[], m: number) => xs.reduce((s, v) => s + (v - m) ** 2, 0) / (xs.length - 1);
  const ma = mean(a);
  const mb = mean(b);
  const se = Math.sqrt(variance(a, ma) / na + variance(b, mb) / nb);
  const half = t95(Math.min(na, nb)) * se;
  return { lo: ma - mb - half, hi: ma - mb + half };
}
