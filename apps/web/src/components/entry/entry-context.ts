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
  /** The backtest session (Phase 6B, Q181): required on a backtest account, and it sets the model. */
  readonly backtestSessionId?: string | null;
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

/** A backtest session a trade can be added to: its account, and the model its trades use. */
export interface SessionOption extends Option {
  readonly accountId: string;
  readonly modelId: string;
  /** The session's default instrument (its id here), when it is one of yours. */
  readonly pair?: string | null;
  /** Its costs per lot, shown as a reminder ("$5 per lot"). */
  readonly costLabel?: string | null;
  /** Its costs per lot, round turn, booked on the exit fills by "Apply session costs". */
  readonly costPerLot?: number;
}

export interface EntryContext {
  /** `backtest`: the account's trades belong to a session (Q181). */
  readonly accounts: readonly (Option & { readonly currency: string; readonly backtest?: boolean })[];
  /** The backtest sessions open for new trades (the app); none in the lab. */
  readonly sessions?: readonly SessionOption[];
  /** Where to start one when a backtest account has none. */
  readonly newSessionHref?: string;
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
  /** The position-size helper (V1.1 P1-4): your risk % and each account's balance now; absent = no helper. */
  readonly sizing?: EntrySizing;
  /** Your last live trade, for Duplicate last trade (V1.1 P1-5); absent or null = none. */
  readonly lastTrade?: LastTrade | null;
}

export interface EntrySizing {
  /** Your Risk per trade and discretionary cap, %; null = off. */
  readonly maxRiskPct: number | null;
  readonly discretionRiskPct: number | null;
  /** Each account's realised balance now, by account id; "" is the lab's single account. An account with no readable balance is left out. */
  readonly balances: Readonly<Record<string, number>>;
  /** The cap while the drawdown rule has cut risk, %; null or absent = no drawdown rule. */
  readonly reducedRiskPct?: number | null;
  /** Accounts whose risk the drawdown rule has cut now (risk_management §3, Q59), by account id. */
  readonly reduced?: Readonly<Record<string, boolean>>;
}

/** What Duplicate last trade copies: never prices, times or the stop (they are this trade's own). */
export interface LastTrade {
  readonly accountId: string | null;
  readonly pair: string;
  readonly model: string | null;
  readonly discretionary: boolean;
  readonly side: "Buy" | "Sell";
  readonly lots: number | null;
  /** "EUR/USD, long, 19 Nov": how the button names it. */
  readonly label: string;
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
  const account = ctx.accounts.find((a) => a.id === form.accountId);
  const needsSession = !!account?.backtest && !sessionFor(form, ctx);
  const missing = [...(ctx.accounts.length && !account ? ["Account"] : []), ...(needsSession ? ["Session"] : []), ...derived.missing];
  return { ...derived, missing, setups: form.model ? (ctx.setups[form.model] ?? []) : [] };
}

/** The form's session, when it is one of the chosen account's open sessions. */
export function sessionFor(form: Pick<TradeForm, "accountId" | "backtestSessionId">, ctx: Pick<EntryContext, "sessions">): SessionOption | null {
  return ctx.sessions?.find((s) => s.id === form.backtestSessionId && s.accountId === form.accountId) ?? null;
}
