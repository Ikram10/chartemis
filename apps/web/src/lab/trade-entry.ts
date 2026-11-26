import { deriveEntry, TAG_LIBRARY_TEMPLATE, type EntryDerived, type EntryFill } from "@chartemis/core";
import type { FixtureModel, FixturePair } from "./fixtures";
import { TEMPLATE_KEY_OF } from "./fixture-review";
import { LAB_PIP_SIZE, LAB_SETTINGS, labInstrument } from "./trading-settings";

/**
 * Add trade (design-direction §2.5): the lab form, mapped onto core `deriveEntry` (Phase 4A).
 * Every figure comes from core; the component only shows them. Required to save (Ikram, 19 Nov 2026): pair, an entry and an exit fill, a stop (or
 * "No stop" ticked) and the model.
 */

export const PIP = LAB_PIP_SIZE;
export const PAIRS: readonly FixturePair[] = ["EUR/USD", "USD/CAD"];
export const MODELS: readonly FixtureModel[] = ["SLQ", "Traditional SMC", "SMC 2.0"];

/** A fill as typed: UK time (the lab's zone), $ costs. */
export type Fill = EntryFill;

export interface TradeForm {
  readonly pair: FixturePair | null;
  readonly fills: readonly Fill[];
  readonly stop: number | null;
  readonly target: number | null;
  readonly model: FixtureModel | null;
  readonly setup: string | null;
  /** Saved with the No stop flag (and no R) instead of a stop. */
  readonly noStop: boolean;
  /** A trade not taken: planned entry, stop and target, no fills; excluded from reports by default. */
  readonly missed: boolean;
  readonly planned: { readonly time: string; readonly side: "Buy" | "Sell"; readonly entry: number | null };
}

export const EMPTY_FORM: TradeForm = {
  pair: null,
  fills: [
    { time: "", side: "Buy", price: null, lots: null, commission: 0, fee: 0 },
    { time: "", side: "Sell", price: null, lots: null, commission: 0, fee: 0 },
  ],
  stop: null,
  target: null,
  model: null,
  setup: null,
  noStop: false,
  missed: false,
  planned: { time: "", side: "Buy", entry: null },
};

/** The 19 Nov fixture trade, as it would be typed in (fixtures.md: entry 1.08425, SL 1.08525, TP 1.08225, 10 lots, $50). */
export const FORM_19_NOV: TradeForm = {
  ...EMPTY_FORM,
  pair: "EUR/USD",
  fills: [
    { time: "2026-11-19T08:42", side: "Sell", price: 1.08425, lots: 10, commission: 25, fee: 0 },
    { time: "2026-11-19T09:57", side: "Buy", price: 1.08225, lots: 10, commission: 25, fee: 0 },
  ],
  stop: 1.08525,
  target: 1.08225,
  model: "SLQ",
  setup: "slq london sweep asia",
};

/** The same trade with the stop typed on the profit side (below a short's entry). */
export const FORM_WRONG_STOP: TradeForm = { ...FORM_19_NOV, stop: 1.08325 };

export const FORM_MISSED: TradeForm = {
  ...EMPTY_FORM,
  pair: "EUR/USD",
  fills: [],
  stop: 1.08525,
  target: 1.08225,
  model: "SLQ",
  setup: "slq london sweep asia",
  missed: true,
  planned: { time: "2026-11-19T08:20", side: "Sell", entry: 1.08425 },
};

/** Core's derived values for the form, plus the setups offered for its model. */
export interface Derived extends EntryDerived {
  /** Setups offered for the model (the model's own setup tags; playbook §8). */
  readonly setups: readonly string[];
}

/** The lab's account is the FTMO account, in USD (16 Nov 2026). */
const LAB_ACCOUNT_CURRENCY = "USD";

export function deriveForm(form: TradeForm): Derived {
  const derived = deriveEntry(
    {
      instrument: form.pair ? labInstrument(form.pair) : null,
      fills: form.fills,
      stop: form.stop,
      target: form.target,
      hasModel: form.model !== null,
      noStop: form.noStop,
      missed: form.missed,
      planned: form.planned,
    },
    { accountCurrency: LAB_ACCOUNT_CURRENCY, settings: LAB_SETTINGS },
  );
  const key = form.model ? TEMPLATE_KEY_OF[form.model] : null;
  // The library's Setups scoped to the model; SLQ's picks (pro / counter trend, pd swept) are their own categories, picked on review.
  const setups = key ? TAG_LIBRARY_TEMPLATE.find((c) => c.id === "setups")!.tags.filter((t) => t.models.includes(key)).map((t) => t.value) : [];
  return { ...derived, setups };
}
