import {
  computeR,
  deriveSession,
  deriveWindow,
  pipValuePerLotUsd,
  TAXONOMY,
  validateStop,
  TZ_UK,
  zonedWallTimeToUtc,
  type RResult,
  type StopRejection,
} from "@chartemis/core";
import type { FixtureModel, FixturePair } from "./fixtures";
import { MODEL_ID } from "./trade-page-data";

/**
 * Add trade (design-direction §2.5): the form's values and what follows from them. Every figure
 * comes from core (`computeR`, `validateStop`, pip value, window and session); the component only
 * shows them. Required to save (Ikram, 19 Nov 2026): pair, an entry and an exit fill, a stop (or
 * "No stop" ticked) and the model.
 */

export const PIP = 0.0001;
export const PAIRS: readonly FixturePair[] = ["EUR/USD", "USD/CAD"];
export const MODELS: readonly FixtureModel[] = ["SLQ", "Traditional SMC", "SMC 2.0"];

export interface Fill {
  /** "YYYY-MM-DDTHH:MM" or with seconds, UK time. */
  readonly time: string;
  readonly side: "Buy" | "Sell";
  readonly price: number | null;
  readonly lots: number | null;
  /** $, positive. */
  readonly commission: number;
  /** $, positive. */
  readonly fee: number;
}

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
  stop: 1.0852,
  target: 1.0822,
  model: "SLQ",
  setup: "slq london sweep asia",
  missed: true,
  planned: { time: "2026-11-19T13:20", side: "Sell", entry: 1.0842 },
};

const ukInstant = (time: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(time);
  return m ? zonedWallTimeToUtc(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]), TZ_UK) : null;
};

export interface Derived {
  readonly direction: "long" | "short" | null;
  readonly entry: number | null;
  readonly exit: number | null;
  readonly lots: number;
  readonly exitLots: number;
  readonly grossPips: number | null;
  readonly gross: number | null;
  readonly commission: number;
  readonly fees: number;
  readonly net: number | null;
  /** Null until there are enough fills to compute. */
  readonly r: RResult | null;
  readonly stopCheck: { readonly ok: true } | { readonly ok: false; readonly reason: StopRejection } | null;
  readonly plannedR: number | null;
  readonly window: string | null;
  readonly session: string | null;
  /** Setups offered for the model (the model's own setup tags; playbook §8). */
  readonly setups: readonly string[];
  readonly missing: readonly string[];
}

const weighted = (fills: readonly Fill[]) => {
  const lots = fills.reduce((a, f) => a + (f.lots ?? 0), 0);
  return lots ? fills.reduce((a, f) => a + (f.price ?? 0) * (f.lots ?? 0), 0) / lots : null;
};

export function deriveForm(form: TradeForm): Derived {
  const complete = form.fills.filter((f) => f.time && f.price !== null && f.lots !== null && f.lots > 0);
  const first = complete[0];
  const direction = first ? (first.side === "Buy" ? "long" : "short") : form.missed ? (form.planned.side === "Buy" ? "long" : "short") : null;
  const opening = first ? complete.filter((f) => f.side === first.side) : [];
  const closing = first ? complete.filter((f) => f.side !== first.side) : [];
  const entry = form.missed ? form.planned.entry : weighted(opening);
  const exit = weighted(closing);
  const lots = opening.reduce((a, f) => a + f.lots!, 0);
  const exitLots = closing.reduce((a, f) => a + f.lots!, 0);
  const sign = direction === "short" ? -1 : 1;
  const pipValue = form.pair && entry !== null ? pipValuePerLotUsd(form.pair === "EUR/USD" ? "EURUSD" : "USDCAD", form.pair === "USD/CAD" ? entry : undefined) : null;
  const grossPips = entry !== null && exit !== null ? (sign * (exit - entry)) / PIP : null;
  const gross = grossPips !== null && pipValue !== null ? closing.reduce((a, f) => a + ((sign * (f.price! - entry!)) / PIP) * f.lots! * pipValue, 0) : null;
  const commission = complete.reduce((a, f) => a + f.commission, 0);
  const fees = complete.reduce((a, f) => a + f.fee, 0);
  const net = gross !== null ? gross - commission - fees : null;
  const stopCheck = direction && entry !== null ? validateStop(direction, entry, form.noStop ? null : form.stop) : null;
  const r =
    !form.missed && direction && entry !== null && gross !== null && pipValue !== null
      ? computeR({ direction, entry, stop: form.noStop ? null : form.stop, lots, pipSize: PIP, pipValuePerLot: pipValue, grossPnl: gross, commission: commission + fees, swap: 0 })
      : null;
  const plannedR =
    entry !== null && form.stop !== null && form.target !== null && stopCheck?.ok ? Math.abs(form.target - entry) / Math.abs(entry - form.stop) : null;
  const at = ukInstant(form.missed ? form.planned.time : (first?.time ?? ""));
  const modelId = form.model ? MODEL_ID[form.model] : null;
  // Setup tags only; SLQ context tags (pro / counter trend, pd swept) are their own picks on review.
  const setups = TAXONOMY.find((c) => c.id === "setups")!.tags.filter((t) => modelId && t.model === modelId && !t.pick).map((t) => t.value);

  const missing: string[] = [];
  if (!form.pair) missing.push("Pair");
  if (form.missed) {
    if (!form.planned.time || form.planned.entry === null) missing.push("Planned entry and time");
  } else {
    if (!opening.length) missing.push("An entry fill");
    if (!closing.length) missing.push("An exit fill");
  }
  if (!form.noStop && form.stop === null) missing.push("Stop (or tick No stop)");
  if (!form.noStop && form.stop !== null && stopCheck && !stopCheck.ok) missing.push("A stop on the loss side of entry (or tick No stop)");
  if (!form.model) missing.push("Model");

  return {
    direction,
    entry,
    exit,
    lots,
    exitLots,
    grossPips,
    gross,
    commission,
    fees,
    net,
    r,
    stopCheck: stopCheck ? (stopCheck.ok ? { ok: true } : { ok: false, reason: stopCheck.reason }) : null,
    plannedR,
    window: at ? deriveWindow(at) : null,
    session: at ? deriveSession(at) : null,
    setups,
    missing,
  };
}
