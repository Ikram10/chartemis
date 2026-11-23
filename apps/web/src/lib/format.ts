/** Number formatting shared by every component. Signs are always shown for R (design-direction §5.1). */

const MINUS = "−";

/**
 * The one display rounding rule: half away from zero (−1.125 → −1.13, 1.125 → 1.13). A tiny
 * nudge keeps values that land on a half in decimal from rounding the wrong way through binary
 * noise. Statistics add up unrounded values and round only here (Ikram, 17 Nov 2026).
 */
export function roundTo(value: number, digits = 2): number {
  const scale = 10 ** digits;
  const rounded = Math.round(Math.abs(value) * scale + 1e-7) / scale;
  return rounded === 0 ? 0 : Math.sign(value) * rounded;
}

/** The sign of a value as displayed: a figure that rounds to zero has none. */
export const shownSign = (value: number, digits = 2): 1 | -1 | 0 => {
  const shown = roundTo(value, digits);
  return shown > 0 ? 1 : shown < 0 ? -1 : 0;
};

/** "+1.95R", "−1.00R", "0.00R". */
export function formatR(r: number, digits = 2): string {
  const rounded = roundTo(r, digits);
  const sign = rounded > 0 ? "+" : rounded < 0 ? MINUS : "";
  return `${sign}${Math.abs(rounded).toFixed(digits)}R`;
}

/** "58%". */
export function formatPercent(value: number, digits = 0): string {
  return `${roundTo(value, digits).toFixed(digits)}%`;
}

/** "2.86". */
export function formatRatio(value: number, digits = 2): string {
  return roundTo(value, digits).toFixed(digits);
}
