import { roundTo } from "@/lib/format";

/** Price, lot and pip formats, with no lab data: shared by the lab and the real trade page. */

/** Forex prices: plain, five decimals, in mono; never with "$" (design-direction §3). */
export const formatPrice = (price: number) => price.toFixed(5);

export const formatLots = (lots: number) => lots.toFixed(2);

export const formatPips = (pips: number, signed = true) => {
  const shown = roundTo(pips, 1);
  return `${shown < 0 ? "−" : signed && shown > 0 ? "+" : ""}${Math.abs(shown).toFixed(1)}`;
};
