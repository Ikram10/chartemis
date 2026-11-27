/**
 * Pips and pip values from the user's instruments (3R-ii-a; no pip size is assumed).
 *
 * Ikram's template (risk_management.md §1): EUR/USD is $10 per pip per standard lot; USD/CAD is
 * $10 ÷ the USD/CAD rate (≈ $7.20 at 1.39), recalculated each trade. Conversion to another account
 * currency is not in the docs and is not done here.
 */

import { PIP_VALUE_DEFAULT_CURRENCY, type Instrument } from "../settings/types";

/** Pip value per standard lot, in the account's currency. `rate` is the pair's price, needed for a quote-divided rule. */
export function pipValuePerLot(instrument: Pick<Instrument, "symbol" | "pipValue">, rate?: number): number {
  const rule = instrument.pipValue;
  if (rule.kind === "fixed") return rule.amount;
  if (rate === undefined || !Number.isFinite(rate) || rate <= 0) {
    throw new RangeError(`${instrument.symbol} pip value needs its current rate`);
  }
  return rule.amount / rate;
}

/** Pips from `a` to `b` (positive when b is above a). */
export function pipsBetween(a: number, b: number, instrument: Pick<Instrument, "pipSize">): number {
  if (!(instrument.pipSize > 0)) throw new RangeError("An instrument's pip size must be above 0");
  return (b - a) / instrument.pipSize;
}

/** The currency an instrument's pip value is in (Q115; "USD" when the rule names none). */
export const pipValueCurrency = (instrument: Pick<Instrument, "pipValue">): string =>
  (instrument.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY).trim().toUpperCase();

/**
 * Pip value per standard lot in the account's currency, or null when the instrument's pip value is
 * in another currency (Ikram, 26 Nov 2026, Q115). There is no conversion: the trade keeps its P&L and
 * has no R until a pip value in its account's currency exists.
 */
export function pipValueFor(instrument: Pick<Instrument, "symbol" | "pipValue">, accountCurrency: string, rate?: number): number | null {
  if (pipValueCurrency(instrument) !== accountCurrency.trim().toUpperCase()) return null;
  return pipValuePerLot(instrument, rate);
}
