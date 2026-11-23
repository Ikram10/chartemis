/**
 * Pip value per standard lot, in US dollars.
 *
 * risk_management.md §1: EUR/USD is $10 per pip per standard lot; USD/CAD is
 * $10 ÷ USD/CAD rate (≈ $7.20 at 1.39), recalculated each trade.
 * Conversion to a non-USD account currency is not in the docs and is not done here.
 */

import { RULES, type Pair } from "../config/rules";

export function pipValuePerLotUsd(pair: Pair, usdCadRate?: number): number {
  const rule = RULES.pipValuePerLot.value[pair];
  if (rule.kind === "fixed") return rule.usd;
  if (usdCadRate === undefined || !Number.isFinite(usdCadRate) || usdCadRate <= 0) {
    throw new RangeError("USD/CAD pip value needs the current USD/CAD rate");
  }
  return rule.numeratorUsd / usdCadRate;
}
