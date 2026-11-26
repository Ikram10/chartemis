/**
 * The lab's trading settings and instruments (3R-ii-a): the fixture month is Ikram's, so the lab
 * reads his London/NY FX template. The real app reads each user's own settings (ii-a-3).
 */
import { INSTRUMENTS_TEMPLATE_LONDON_NY, TRADING_TEMPLATE_LONDON_NY, pipsBetween, pipValuePerLot, type Instrument, type TradingSettings } from "@chartemis/core";

export const LAB_SETTINGS: TradingSettings = TRADING_TEMPLATE_LONDON_NY;
export const LAB_INSTRUMENTS: readonly Instrument[] = INSTRUMENTS_TEMPLATE_LONDON_NY;

/** The lab instrument for a pair, written "EURUSD" or "EUR/USD". */
export function labInstrument(pair: string): Instrument {
  const symbol = pair.replace("/", "").toUpperCase();
  const instrument = LAB_INSTRUMENTS.find((i) => i.symbol === symbol);
  if (!instrument) throw new RangeError(`No lab instrument for ${pair}`);
  return instrument;
}

/** Pip value per standard lot for a lab pair; `rate` for a quote-divided pair (USD/CAD). */
export const labPipValue = (pair: string, rate?: number) => pipValuePerLot(labInstrument(pair), rate);

/** Pips from a to b on a lab pair. */
export const labPips = (a: number, b: number, pair: string) => pipsBetween(a, b, labInstrument(pair));

/** The fixture month's pip size: both lab pairs share it (checked), so fixture maths can use one. */
export const LAB_PIP_SIZE: number = (() => {
  const sizes = new Set(LAB_INSTRUMENTS.map((i) => i.pipSize));
  if (sizes.size !== 1) throw new Error("The lab pairs no longer share a pip size: use labInstrument(pair).pipSize");
  return [...sizes][0]!;
})();
