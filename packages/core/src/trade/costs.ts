/**
 * An instrument's own costs on one trade (V1.2 P0-3, Ikram 6 Dec 2026), in the account's currency:
 *
 * - **commission** = commission per unit × size (round turn) + % of notional × (entry notional + exit
 *   notional), where notional = price × size × (pip value ÷ pip size). That is 110,000 for 1 lot of
 *   EUR/USD at 1.10, 100,000 for 1 lot of USD/CAD (whatever its rate), and price × shares for a stock
 *   whose pip value is the pip size;
 * - **fee** = the fee per trade, once.
 *
 * Costs in another currency than the account's use the same rate as the pip value (a backtest
 * session's, P0-4); with none, there are no costs (`null`), as there is no R. Rounded to the cent.
 */

import { instrumentSpec, type Instrument } from "../settings/types";
import { pipValueCurrency, pipValuePerLot, rateInto, type CurrencyRates } from "./pip";

export interface TradeCostInput {
  readonly instrument: Pick<Instrument, "symbol" | "pipSize" | "pipValue" | "costs">;
  readonly accountCurrency: string;
  readonly entry: number;
  readonly exit: number;
  /** Lots, shares, contracts or coins (one size in, the same out). */
  readonly size: number;
  readonly rates?: CurrencyRates;
}

export interface TradeCosts {
  readonly commission: number;
  readonly fee: number;
}

/** To the cent, with slack so a binary half cent (1.005) rounds up. */
export const cents = (v: number): number => Math.round((v + Math.sign(v) * Number.EPSILON * Math.max(1, Math.abs(v))) * 100) / 100;
const amount = (v: number | null): number => (v !== null && Number.isFinite(v) && v > 0 ? v : 0);

/** Price × size × (pip value ÷ pip size), in the pip value's currency. */
export function notional(instrument: Pick<Instrument, "symbol" | "pipSize" | "pipValue">, price: number, size: number): number {
  if (!(instrument.pipSize > 0)) throw new RangeError("An instrument's pip size must be above 0");
  return price * size * (pipValuePerLot(instrument, price) / instrument.pipSize);
}

/** The trade's commission and fee from the instrument's costs, or null when they can't be converted. */
export function tradeCosts(input: TradeCostInput): TradeCosts | null {
  const { instrument, entry, exit, size } = input;
  const into = rateInto(pipValueCurrency(instrument), input.accountCurrency, input.rates);
  if (into === null) return null;
  const { costs } = instrumentSpec(instrument);
  const perUnit = amount(costs.commissionPerUnit) * size;
  const pct = amount(costs.notionalPct);
  const onNotional = pct > 0 ? (pct / 100) * (notional(instrument, entry, size) + notional(instrument, exit, size)) : 0;
  return { commission: cents((perUnit + onNotional) * into), fee: cents(amount(costs.feePerTrade) * into) };
}

/** Rounded down to the size step, with slack for binary fractions (0.29 ÷ 0.01 = 28.999…). */
export function floorToStep(v: number, step: number): number {
  const steps = Math.floor(v / step + 1e-9);
  return Number((steps * step).toFixed(decimalsOf(step)));
}

/** The decimals a step is written with (0.25 → 2, 1 → 0, 1e-8 → 8). */
export function decimalsOf(step: number): number {
  for (let d = 0; d <= 10; d++) if (Math.abs(Math.round(step * 10 ** d) - step * 10 ** d) < 1e-9) return d;
  return 10;
}
