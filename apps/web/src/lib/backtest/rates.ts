import { ratesOk, type CurrencyRates } from "@chartemis/core";

/**
 * A session's stored currency rates (V1.2 P0-4, `backtest_sessions.fx_rates`), as core reads them. A
 * value that isn't a valid rates object (it can't be, 0030 checks it) reads as no rates, never a guess.
 */
export function ratesOf(v: unknown): CurrencyRates {
  return ratesOk(v) ? { ...(v as Record<string, number>) } : {};
}

/**
 * A live trade's stored ECB rate (Q115 reopened, 0039, `trades.fx`) as rates core reads: one
 * currency into the account's. Anything else (0039 checks it) reads as no rates, never a guess.
 */
export function ratesOfTradeFx(v: unknown): CurrencyRates {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const { from, rate } = v as { from?: unknown; rate?: unknown };
  return typeof from === "string" && /^[A-Z]{3}$/.test(from) && typeof rate === "number" && Number.isFinite(rate) && rate > 0 ? { [from]: rate } : {};
}
