/**
 * Pips and pip values from the user's instruments (3R-ii-a; no pip size is assumed).
 *
 * Ikram's template (risk_management.md §1): EUR/USD is $10 per pip per standard lot; USD/CAD is
 * $10 ÷ the USD/CAD rate (≈ $7.20 at 1.39), recalculated each trade. Conversion to another account
 * currency is not in the docs; it is done only on a backtest session's fixed rate (V1.2 P0-4).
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
 * Rates from a pip value's currency into the account's currency (V1.2 P0-4, Ikram 6 Dec 2026): a
 * backtest session names one fixed rate per foreign currency, for example `{ USD: 0.79 }` on a GBP
 * account. Live trades pass none (Q115 stands: no conversion outside a backtest session).
 */
export type CurrencyRates = Readonly<Record<string, number>>;

/** The rate from `from` into `to`: 1 for the same currency, the named rate, else null. */
export function rateInto(from: string, to: string, rates?: CurrencyRates): number | null {
  const f = from.trim().toUpperCase();
  const t = to.trim().toUpperCase();
  if (f === t) return 1;
  const rate = rates?.[f];
  return rate !== undefined && Number.isFinite(rate) && rate > 0 ? rate : null;
}

/**
 * Pip value per unit in the account's currency, or null when the instrument's pip value is in another
 * currency and no rate converts it (Q115; V1.2 P0-4 for a backtest session's rate). With no rate the
 * trade keeps its P&L and has no R.
 */
export function pipValueFor(instrument: Pick<Instrument, "symbol" | "pipValue">, accountCurrency: string, rate?: number, rates?: CurrencyRates): number | null {
  const into = rateInto(pipValueCurrency(instrument), accountCurrency, rates);
  if (into === null) return null;
  return pipValuePerLot(instrument, rate) * into;
}
