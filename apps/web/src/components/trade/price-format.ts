import { roundTo } from "@/lib/format";

/** Price, lot and pip formats, with no lab data: shared by the lab and the real trade page. */

/** Prices: plain, in mono, never with "$" (design-direction §3). Five decimals unless the instrument says otherwise. */
export const formatPrice = (price: number, digits = 5) => price.toFixed(digits);

/** Decimals a price is quoted to: one more than the pip size (0.0001 → 5, 0.01 → 3). */
export const priceDigitsOf = (pipSize: number) => Math.min(8, Math.max(0, Math.round(-Math.log10(pipSize)) + 1));

export const formatLots = (lots: number) => lots.toFixed(2);

export const formatPips = (pips: number, signed = true) => {
  const shown = roundTo(pips, 1);
  return `${shown < 0 ? "−" : signed && shown > 0 ? "+" : ""}${Math.abs(shown).toFixed(1)}`;
};
