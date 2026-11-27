/**
 * Add trade's form and what it needs to work out a trade, shared by the lab (fixture month) and the
 * app (the user's own accounts, instruments, models and settings). Every figure comes from core
 * `deriveEntry`; the component only shows them. The app's server action works the same figures out
 * again from the form, never trusting the browser's.
 */
import { deriveEntry, type EntryDerived, type EntryFill, type EntryForm, type Instrument, type TradingSettings } from "@chartemis/core";

/** A fill as typed: a wall time in the user's zone, positive costs. */
export type Fill = EntryFill;

export interface TradeForm {
  /** The account the trade is in (the app); the lab has one account. */
  readonly accountId?: string | null;
  /** The instrument's id (the app) or its label (the lab). */
  readonly pair: string | null;
  /** The model's id (the app) or its name (the lab); null for a discretionary trade with none. */
  readonly model: string | null;
  /** Partly or wholly outside the model's rules (Q101): it may name no model. */
  readonly discretionary?: boolean;
  readonly fills: readonly Fill[];
  readonly stop: number | null;
  readonly target: number | null;
  readonly setup: string | null;
  /** Saved with the No stop flag (and no R) instead of a stop. */
  readonly noStop: boolean;
  /** A trade not taken: planned entry, stop and target, no fills; excluded from reports by default. */
  readonly missed: boolean;
  readonly planned: { readonly time: string; readonly side: "Buy" | "Sell"; readonly entry: number | null };
}

export interface Option {
  readonly id: string;
  readonly label: string;
}

export interface EntryContext {
  readonly accounts: readonly (Option & { readonly currency: string })[];
  /** The instruments offered, with their pip size and value (id = the form's `pair`). */
  readonly instruments: readonly (Pick<Instrument, "symbol" | "pipSize" | "pipValue"> & Option)[];
  readonly models: readonly Option[];
  /** Setup tags offered per model id. */
  readonly setups: Readonly<Record<string, readonly string[]>>;
  readonly settings: Pick<TradingSettings, "timeZone" | "anchorZone" | "sessions" | "executionWindows">;
  /** Used when the form names no account (the lab). */
  readonly defaultCurrency: string;
  /** Shown beside the times, e.g. "UK time (Europe/London)". */
  readonly zoneLabel: string;
  readonly backHref: string;
  readonly importHref: string;
  /** The app lets a discretionary trade name no model (Q101); the lab keeps its approved form. */
  readonly allowDiscretionary: boolean;
}

export const EMPTY_FORM: TradeForm = {
  pair: null,
  fills: [
    { time: "", side: "Buy", price: null, lots: null, commission: 0, fee: 0, swap: 0 },
    { time: "", side: "Sell", price: null, lots: null, commission: 0, fee: 0, swap: 0 },
  ],
  stop: null,
  target: null,
  model: null,
  setup: null,
  noStop: false,
  missed: false,
  planned: { time: "", side: "Buy", entry: null },
};

export interface Derived extends EntryDerived {
  /** Setups offered for the model (the model's own setup tags; playbook §8). */
  readonly setups: readonly string[];
}

/** Core's entry form for this form: its instrument found in the context. */
export function entryFormOf(form: TradeForm, ctx: Pick<EntryContext, "instruments">): EntryForm {
  return {
    instrument: ctx.instruments.find((i) => i.id === form.pair) ?? null,
    fills: form.fills,
    stop: form.stop,
    target: form.target,
    hasModel: form.model !== null,
    noStop: form.noStop,
    missed: form.missed,
    planned: form.planned,
  };
}

/** The form's figures, through core. */
export function deriveTradeForm(form: TradeForm, ctx: EntryContext): Derived {
  const currency = ctx.accounts.find((a) => a.id === form.accountId)?.currency ?? ctx.defaultCurrency;
  const derived = deriveEntry(
    entryFormOf(form, ctx),
    { accountCurrency: currency, settings: ctx.settings, requireModel: !(ctx.allowDiscretionary && form.discretionary) },
  );
  const missing = ctx.accounts.length && !ctx.accounts.some((a) => a.id === form.accountId) ? ["Account", ...derived.missing] : derived.missing;
  return { ...derived, missing, setups: form.model ? (ctx.setups[form.model] ?? []) : [] };
}
