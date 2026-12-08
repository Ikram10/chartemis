import { TAG_LIBRARY_TEMPLATE, type EntryFill } from "@chartemis/core";
import { deriveTradeForm, EMPTY_FORM as SHARED_EMPTY, type Derived, type EntryContext, type TradeForm as SharedTradeForm } from "@/components/entry/entry-context";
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

/** The lab form: `pair` is the pair's label and `model` the model's name. */
export type TradeForm = SharedTradeForm;

export const EMPTY_FORM: TradeForm = SHARED_EMPTY;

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

export type { Derived } from "@/components/entry/entry-context";

/** The lab's account is the FTMO account, in USD (16 Nov 2026), times in UK time. */
export const LAB_ENTRY_CONTEXT: EntryContext = {
  accounts: [],
  instruments: PAIRS.map((pair) => ({ ...labInstrument(pair), id: pair, label: pair })),
  models: MODELS.map((m) => ({ id: m, label: m })),
  // The library's Setups scoped to the model; SLQ's picks (pro / counter trend, pd swept) are their own categories, picked on review.
  setups: Object.fromEntries(MODELS.map((m) => [m, TAG_LIBRARY_TEMPLATE.find((c) => c.id === "setups")!.tags.filter((t) => t.models.includes(TEMPLATE_KEY_OF[m])).map((t) => t.value)])),
  settings: LAB_SETTINGS,
  defaultCurrency: "USD",
  zoneLabel: "UK time (Europe/London)",
  backHref: "/lab/trades/table",
  importHref: "/lab/import",
  allowDiscretionary: false,
  // The lab's one account ("") at the fixture month's end balance (fixtures.md Derived), your 1% and 0.5%.
  sizing: { maxRiskPct: 1, discretionRiskPct: 0.5, balances: { "": 110_554.45 } },
  // The fixture month's last trade (19 Nov).
  lastTrade: { accountId: null, pair: "EUR/USD", model: "SLQ", discretionary: false, side: "Sell", lots: 10, commission: 50, label: "EUR/USD, short, 19 Nov" },
};

export const deriveForm = (form: TradeForm): Derived => deriveTradeForm(form, LAB_ENTRY_CONTEXT);
