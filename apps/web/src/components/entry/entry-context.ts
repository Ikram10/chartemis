/**
 * Add trade's form and what it needs to work out a trade, shared by the lab (fixture month) and the
 * app (the user's own accounts, instruments, models and settings). Every figure comes from core
 * `deriveEntry`; the component only shows them. The app's server action works the same figures out
 * again from the form, never trusting the browser's.
 */
import { cents, deriveEntry, tradeCosts, type CurrencyRates, type EntryDerived, type EntryFill, type EntryForm, type Instrument, type TradingSettings } from "@chartemis/core";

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
  /** Its cost per unit, shown as a reminder ("$5 per unit"); null = each instrument's own costs. */
  readonly costLabel?: string | null;
  /** Its cost per unit, round turn, booked on the exit fills by "Apply costs"; absent = the instrument's own. */
  readonly costPerLot?: number | null;
  /** Its fixed currency rates into the account's (V1.2 P0-4): R and costs use them. */
  readonly rates?: CurrencyRates;
  /** Its market dates (YYYY-MM-DD): a typed date outside them is named, and still saves. */
  readonly range?: { readonly from: string; readonly to: string };
}

export interface EntryContext {
  /** `backtest`: the account's trades belong to a session (Q181). */
  readonly accounts: readonly (Option & { readonly currency: string; readonly backtest?: boolean })[];
  /** The backtest sessions open for new trades (the app); none in the lab. */
  readonly sessions?: readonly SessionOption[];
  /**
   * The ECB's latest reference rates into each live account currency (Q115 reopened, 0039), so the
   * form can show R before Save; the server converts at the rate before the trade's own day. None in the lab.
   */
  readonly liveRates?: Readonly<Record<string, CurrencyRates>>;
  /** Where to start one when a backtest account has none. */
  readonly newSessionHref?: string;
  /** The instruments offered, with their pip size and value (id = the form's `pair`). */
  readonly instruments: readonly (Pick<Instrument, "symbol" | "pipSize" | "pipValue" | "unit" | "stepName" | "sizeStep" | "minSize" | "costs"> & Option)[];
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

/** What Duplicate last trade copies: never prices, times, swap or the stop (they are this trade's own). */
export interface LastTrade {
  readonly accountId: string | null;
  readonly pair: string;
  readonly model: string | null;
  readonly discretionary: boolean;
  readonly side: "Buy" | "Sell";
  readonly lots: number | null;
  /** Its commission, in its account's money; copied onto the exit fill (V1.2 P2-c), as quick entry books it. */
  readonly commission: number;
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
/** `rates`: the server's own (the ECB rate before the trade's day, Q115) in place of the preview's. */
export function deriveTradeForm(form: TradeForm, ctx: EntryContext, rates?: CurrencyRates): Derived {
  const currency = ctx.accounts.find((a) => a.id === form.accountId)?.currency ?? ctx.defaultCurrency;
  const account = ctx.accounts.find((a) => a.id === form.accountId);
  const derived = deriveEntry(
    entryFormOf(form, ctx),
    // A session's trade converts at the session's rates (V1.2 P0-4); a live one at the ECB's (Q115, 0039).
    { accountCurrency: currency, settings: ctx.settings, requireModel: !(ctx.allowDiscretionary && form.discretionary), rates: rates ?? ratesFor(form, ctx) },
  );
  const needsSession = !!account?.backtest && !sessionFor(form, ctx);
  const missing = [...(ctx.accounts.length && !account ? ["Account"] : []), ...(needsSession ? ["Session"] : []), ...derived.missing];
  return { ...derived, missing, setups: form.model ? (ctx.setups[form.model] ?? []) : [] };
}

/** The form's session, when it is one of the chosen account's open sessions. */
export function sessionFor(form: Pick<TradeForm, "accountId" | "backtestSessionId">, ctx: Pick<EntryContext, "sessions">): SessionOption | null {
  return ctx.sessions?.find((s) => s.id === form.backtestSessionId && s.accountId === form.accountId) ?? null;
}

/**
 * The rates a form's trade is worked out on: its session's on a backtest account; on a live account
 * the ECB's latest (Q115 reopened, 0039: a preview; the server uses the rate before the trade's day).
 */
export function ratesFor(form: Pick<TradeForm, "accountId" | "backtestSessionId">, ctx: Pick<EntryContext, "accounts" | "sessions" | "liveRates">): CurrencyRates | undefined {
  const account = ctx.accounts.find((a) => a.id === form.accountId);
  if (!account) return undefined;
  return account.backtest ? sessionFor(form, ctx)?.rates : ctx.liveRates?.[account.currency.toUpperCase()];
}

/**
 * The costs "Apply costs" books (V1.2 P0-3): the session's cost per unit when it sets one (per unit on
 * each exit fill), else the instrument's own costs worked out on the average entry and exit and the
 * entry size (commission split over the exit fills by size, the fee on the last). Entry fills carry
 * none. Null when there is nothing to book, or the costs can't be converted into the account's currency.
 */
export function costsApplied(form: TradeForm, ctx: EntryContext): { readonly fills: Fill[]; readonly source: "session" | "instrument" } | null {
  const fills = form.fills;
  const opening = fills[0]?.side;
  if (!opening) return null;
  const isExit = (f: Fill) => f.side !== opening;
  const exitFills = fills.filter(isExit);
  const exitLots = exitFills.reduce((t, f) => t + (f.lots ?? 0), 0);
  if (!exitFills.length || !(exitLots > 0) || exitFills.some((f) => f.lots === null)) return null;
  // A total split over the exit fills by size, rounded cumulatively with core `cents` (as quick entry
  // rounds): every share is at least 0 and the shares always add up to the total.
  const split = (total: number, fee: number | null, source: "session" | "instrument") => {
    let before = 0;
    let done = 0;
    const last = fills.lastIndexOf(exitFills[exitFills.length - 1]!);
    return {
      source,
      fills: fills.map((f, n) => {
        if (!isExit(f)) return { ...f, commission: 0, fee: 0 };
        done += f.lots!;
        const upTo = n === last ? total : cents((total * done) / exitLots);
        const share = cents(upTo - before);
        before = upTo;
        return { ...f, commission: share, fee: fee === null ? f.fee : n === last ? fee : 0 };
      }),
    };
  };
  const session = sessionFor(form, ctx);
  if (session && typeof session.costPerLot === "number") return split(cents(session.costPerLot * exitLots), null, "session");
  const instrument = ctx.instruments.find((i) => i.id === form.pair);
  if (!instrument?.costs || !(instrument.costs.commissionPerUnit || instrument.costs.feePerTrade || instrument.costs.notionalPct)) return null;
  const avg = (fs: Fill[]) => {
    const lots = fs.reduce((t, f) => t + (f.lots ?? 0), 0);
    return lots > 0 && fs.every((f) => f.price !== null && f.lots !== null) ? { lots, price: fs.reduce((t, f) => t + f.price! * f.lots!, 0) / lots } : null;
  };
  const entries = avg(fills.filter((f) => !isExit(f)));
  const exits = avg(exitFills);
  if (!entries || !exits) return null;
  const currency = ctx.accounts.find((a) => a.id === form.accountId)?.currency ?? ctx.defaultCurrency;
  const costs = tradeCosts({ instrument, accountCurrency: currency, entry: entries.price, exit: exits.price, size: entries.lots, rates: ratesFor(form, ctx) });
  return costs ? split(costs.commission, costs.fee, "instrument") : null;
}
