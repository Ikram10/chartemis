import { instrumentWords, type Instrument } from "@chartemis/core";
import { CURRENCY_SYMBOL, type Currency } from "@/lib/accounts/model";

/** An account currency's symbol ("£"), or its code and a space for one with none. */
export const symbolOf = (currency: string): string => CURRENCY_SYMBOL[currency as Currency] ?? `${currency} `;

/**
 * Labels in a single trade's own words (V1.2 P0-2): "Contracts traded", "Gross ticks", "Tick value".
 * An instrument with no unit or step set reads as lots and pips, as before.
 */
export function sizeLabels(spec: Pick<Instrument, "unit" | "stepName" | "sizeStep" | "minSize">) {
  const w = instrumentWords(spec);
  const cap = (x: string) => `${x[0]!.toUpperCase()}${x.slice(1)}`;
  return { Units: cap(w.units), unit: w.unit, units: w.units, steps: w.steps, Step: cap(w.step), size: w.size, sizeNumber: w.sizeNumber };
}
