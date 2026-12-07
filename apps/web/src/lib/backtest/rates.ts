import { ratesOk, type CurrencyRates } from "@chartemis/core";

/**
 * A session's stored currency rates (V1.2 P0-4, `backtest_sessions.fx_rates`), as core reads them. A
 * value that isn't a valid rates object (it can't be, 0030 checks it) reads as no rates, never a guess.
 */
export function ratesOf(v: unknown): CurrencyRates {
  return ratesOk(v) ? { ...(v as Record<string, number>) } : {};
}
