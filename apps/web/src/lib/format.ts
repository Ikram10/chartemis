/** Number formatting shared by every component. Signs are always shown for R (design-direction §5.1). */

const MINUS = "−";

/** "+1.95R", "−1.00R", "0.00R". */
export function formatR(r: number, digits = 2): string {
  const rounded = Number(r.toFixed(digits));
  const sign = rounded > 0 ? "+" : rounded < 0 ? MINUS : "";
  return `${sign}${Math.abs(rounded).toFixed(digits)}R`;
}

/** "58%". */
export function formatPercent(value: number, digits = 0): string {
  return `${value.toFixed(digits)}%`;
}

/** "2.86". */
export function formatRatio(value: number, digits = 2): string {
  return value.toFixed(digits);
}
