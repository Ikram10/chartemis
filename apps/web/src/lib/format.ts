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

/**
 * A planned (target) R: never signed, since it is a plan, not a result: "2.00R". A negative
 * value (a target on the loss side) keeps its minus so it is never hidden.
 */
export function formatPlannedR(r: number, digits = 2): string {
  const rounded = roundTo(r, digits);
  return `${rounded < 0 ? MINUS : ""}${Math.abs(rounded).toFixed(digits)}R`;
}

/** "58%". */
export function formatPercent(value: number, digits = 0): string {
  return `${roundTo(value, digits).toFixed(digits)}%`;
}

/** "2.86". */
export function formatRatio(value: number, digits = 2): string {
  return roundTo(value, digits).toFixed(digits);
}

// ---------- One way to write things (UI upgrade P0-5, 10 Dec 2026) ----------

/** A six-letter FX symbol as a pair, "EURUSD" → "EUR/USD"; any other symbol as stored. */
export const pairLabel = (symbol: string): string => (/^[A-Z]{6}$/.test(symbol) ? `${symbol.slice(0, 3)}/${symbol.slice(3)}` : symbol);

/** A trade's side in sentence case, "Long" / "Short", never capitals. */
export const sideLabel = (direction: string): string => {
  const d = direction.trim().toLowerCase();
  return d === "long" ? "Long" : d === "short" ? "Short" : direction;
};

/** A range label with an en dash and no spaces around it, "7 - 8am" → "7–8am". Other text as stored. */
export const rangeLabel = (label: string): string => label.replace(/(\d)\s*-\s*(\d)/g, "$1–$2");
