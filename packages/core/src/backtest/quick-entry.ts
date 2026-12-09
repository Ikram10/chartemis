/**
 * Quick entry for bar replay (Phase 6): turns a backtest row (times, direction, entry, stop, target,
 * exit) into a core `EntryForm` with one entry fill and one exit fill, so `deriveEntry` and
 * `tradePayload` work unchanged and R stays after costs (non-negotiable 2).
 *
 * - **Size** = balance × the session's risk % ÷ (stop pips × pip value per unit), rounded down to the
 *   instrument's size step (0.01 lot, 1 contract…; V1.2 P0-2), so the risk never exceeds the session's
 *   risk % (the fixture month's $1,000 cap is not used).
 * - **Costs (V1.2 P0-3):** the session's cost per unit × size when the session sets one (an override,
 *   so sessions saved before keep their figures), else the instrument's own costs (core `tradeCosts`).
 *   Both are booked on the exit fill, as a cTrader file books them on the closing deal.
 * - **Rates (V1.2 P0-4):** a pip value in another currency than the account's uses the session's fixed
 *   rate for it; with none, the row can't be sized or saved (Q115).
 * - **Guardrail 1:** with no balance (or one at or below 0) the trade is sized on a notional 10,000;
 *   with no risk % (or 0) it is 1 unit (or the instrument's minimum, when that is larger). Size is
 *   never 0: a stop so wide that the rounding gives less than the minimum uses the minimum and says so.
 * - **Q183:** `balanceUsed` is the balance the trade was sized on (the account's, else the notional
 *   one); the grading panel checks the risk cap against it.
 * - **Partial exits (V1.2 P1):** each partial closes a % of the size at its own price and time, rounded
 *   down to the size step; the row's exit closes the rest. The costs are split over the exit fills by
 *   size, rounded cumulatively to the cent (the shares always add up to the total); the fee goes on the
 *   last exit.
 */

import { instrumentSpec, type Instrument } from "../settings/types";
import { cents, floorToStep, tradeCosts } from "../trade/costs";
import type { EntryFill, EntryForm, FillSide } from "../trade/entry";
import type { ExitReason } from "../trade/save";
import { pipValueFor, type CurrencyRates } from "../trade/pip";
import { checkExcursionFills, type ExcursionCheck } from "../trade/excursion";
import { validateStop, type Direction } from "../trade/stop";
import { parseWallTime } from "../time/zones";

export const NOTIONAL_BALANCE = 10_000;
export const FALLBACK_LOTS = 1;
/** The size step of an instrument that names none (0.01 lot). */
export const MIN_LOTS = 0.01;

export interface QuickEntryRow {
  /** Wall times in the session's chart zone, else yours, "YYYY-MM-DDTHH:MM" (or with seconds): the replayed market times. */
  readonly openTime: string;
  readonly closeTime: string;
  readonly direction: Direction;
  readonly entry: number | null;
  readonly stop: number | null;
  readonly target: number | null;
  readonly exit: number | null;
  /** Partial exits before the last one (V1.2 P1): a % of the size, a price and a wall time. */
  readonly partials?: readonly QuickPartial[];
  /** Why the last exit happened (T, L, E or typed); stored on the trade (0032). */
  readonly exitReason?: ExitReason | null;
  /**
   * The worst and best prices the replay reached while the trade was open (audit P0-7), both or
   * neither. Not part of the form: saved afterwards through `set_trade_excursion` (0020), checked
   * against every fill (Q6, Q129).
   */
  readonly excursion?: { readonly mae: number; readonly mfe: number } | null;
}

export interface QuickPartial {
  /** % of the position closed here, above 0; all partials together below 100. */
  readonly pct: number;
  readonly price: number | null;
  /** A wall time like the row's, between the open and the close. */
  readonly time: string;
}

/** At most this many partial exits on one row (the trade keeps at most 50 legs). */
export const MAX_PARTIALS = 5;

export interface QuickEntrySession {
  /** % of the balance risked per trade; null or 0 = sized at 1 unit. */
  readonly riskPct: number | null;
  /** Round-turn cost per unit, in the account's currency, ≥ 0; null = the instrument's own costs. */
  readonly commissionPerLot: number | null;
  /** Fixed rates from a foreign pip-value currency into the account's (V1.2 P0-4). */
  readonly rates?: CurrencyRates;
}

export interface QuickEntryContext {
  readonly instrument: Pick<Instrument, "symbol" | "pipSize" | "pipValue" | "sizeStep" | "minSize" | "costs">;
  readonly accountCurrency: string;
  /** The account's balance before the trade, or null when unknown. */
  readonly balance: number | null;
}

export type SizingKind = "risk" | "notional" | "fixed" | "minimum";

export interface QuickEntrySizing {
  readonly lots: number;
  /** "risk": on the account's balance; "notional": on 10,000; "fixed": 1 unit; "minimum": the instrument's minimum. */
  readonly kind: SizingKind;
  /** The balance the trade was sized on (Q183): the account's, else the notional 10,000. */
  readonly balanceUsed: number;
  readonly commission: number;
  /** The fee per trade (V1.2 P0-3; 0 with a session override). */
  readonly fee: number;
  /** "session": the session's cost per unit; "instrument": the instrument's own costs. */
  readonly costSource: "session" | "instrument";
  /** The risk these lots take, in % of `balanceUsed` (before costs). */
  readonly riskPct: number;
  /**
   * Q185 (Ikram, 2 Dec 2026): the trade saves, with a warning, when the lots risk more than the
   * session's risk % (0.01 lot on a very wide stop). The preview also warns when `riskPct` is above
   * your cap (the 1.00-lot fallback); the grade then reads Rule break (Q120).
   */
  readonly aboveSessionRisk: boolean;
}

/**
 * "times": a time that doesn't read as a wall time, or a close before the open. "partials": a partial
 * with no price, a % outside (0, 100) or adding up to 100 or more, a time outside open–close, or a
 * size too small to split at the instrument's size step.
 */
export type QuickEntryProblem = "times" | "prices" | "stop" | "pip-value" | "cost" | "partials";

export interface QuickEntryResult {
  readonly form: EntryForm | null;
  readonly sizing: QuickEntrySizing | null;
  readonly problem: QuickEntryProblem | null;
}

const finite = (v: number | null): v is number => v !== null && Number.isFinite(v);

export function quickEntryForm(row: QuickEntryRow, session: QuickEntrySession, ctx: QuickEntryContext): QuickEntryResult {
  const none = (problem: QuickEntryProblem): QuickEntryResult => ({ form: null, sizing: null, problem });
  const override = session.commissionPerLot;
  if (override !== null && (!finite(override) || override < 0)) return none("cost");
  // Wall times in one zone keep their order in UTC, so the user's zone isn't needed to order them;
  // deriveEntry still reads them in that zone (skipped and repeated hours are refused there).
  const opened = parseWallTime(row.openTime, "UTC");
  const closed = parseWallTime(row.closeTime, "UTC");
  if (!opened.ok || !closed.ok || closed.at.getTime() < opened.at.getTime()) return none("times");
  if (!finite(row.entry) || !finite(row.exit) || row.entry <= 0 || row.exit <= 0) return none("prices");
  if (!finite(row.stop) || row.stop <= 0) return none("stop");
  // The same check deriveEntry makes, so a stop it would refuse is never sized.
  if (!validateStop(row.direction, row.entry, row.stop).ok) return none("stop");
  const partials = row.partials ?? [];
  if (partials.length > MAX_PARTIALS) return none("partials");
  for (const x of partials) {
    const at = parseWallTime(x.time, "UTC");
    if (!finite(x.price) || x.price <= 0 || !finite(x.pct) || x.pct <= 0 || x.pct >= 100) return none("partials");
    if (!at.ok || at.at.getTime() < opened.at.getTime() || at.at.getTime() > closed.at.getTime()) return none("partials");
  }
  if (partials.reduce((t, x) => t + x.pct, 0) >= 100) return none("partials");

  const perLot = pipValueFor(ctx.instrument, ctx.accountCurrency, row.entry, session.rates);
  if (perLot === null || !(perLot > 0)) return none("pip-value");

  const ownBalance = finite(ctx.balance) && ctx.balance > 0 ? ctx.balance : null;
  const balanceUsed = ownBalance ?? NOTIONAL_BALANCE;
  let lots: number;
  let kind: SizingKind;
  const { sizeStep, minSize } = instrumentSpec(ctx.instrument);
  if (!finite(session.riskPct) || session.riskPct <= 0) {
    lots = Math.max(floorToStep(FALLBACK_LOTS, sizeStep), minSize);
    kind = "fixed";
  } else {
    const pips = Math.abs(row.entry - row.stop) / ctx.instrument.pipSize;
    lots = floorToStep((balanceUsed * session.riskPct) / 100 / (pips * perLot), sizeStep);
    kind = ownBalance === null ? "notional" : "risk";
    if (lots < minSize) {
      lots = minSize;
      kind = "minimum";
    }
  }
  // Each partial's size, rounded down to the step; the last exit takes the rest, which must be a size too.
  const partLots = partials.map((x) => floorToStep((lots * x.pct) / 100, sizeStep));
  const restLots = Math.round((lots - partLots.reduce((t, l) => t + l, 0)) * 1e8) / 1e8;
  // Each part must be a size you could trade: above 0 and at least the instrument's smallest size (V1.2 P2-b).
  const tradable = (l: number) => l > 0 && l >= minSize - 1e-9;
  if (!partLots.every(tradable) || !tradable(restLots)) return none("partials");
  // In time order (all validated above); a partial at the close time stays before the last exit.
  const ms = (t: string) => {
    const w = parseWallTime(t, "UTC");
    return w.ok ? w.at.getTime() : 0;
  };
  const exits = [...partials.map((x, i) => ({ time: x.time, price: x.price!, lots: partLots[i]! })), { time: row.closeTime, price: row.exit, lots: restLots }].sort((a, b) => ms(a.time) - ms(b.time));
  // The average exit, for the instrument's own costs (a % of notional is on the exit's notional).
  const avgExit = exits.reduce((t, e) => t + e.price * e.lots, 0) / lots;
  const own = override === null ? tradeCosts({ instrument: ctx.instrument, accountCurrency: ctx.accountCurrency, entry: row.entry, exit: avgExit, size: lots, rates: session.rates }) : null;
  // The pip value converted above, so the costs convert at the same rate.
  if (override === null && own === null) return none("pip-value");
  const commission = override !== null ? cents(override * lots) : own!.commission;
  const fee = override !== null ? 0 : own!.fee;
  const stopPips = Math.abs(row.entry - row.stop) / ctx.instrument.pipSize;
  const riskPct = ((lots * stopPips * perLot) / balanceUsed) * 100;
  const aboveSessionRisk = kind === "minimum" && finite(session.riskPct) && riskPct > session.riskPct;
  const [open, close]: [FillSide, FillSide] = row.direction === "long" ? ["Buy", "Sell"] : ["Sell", "Buy"];
  // The commission split over the exits by size, cumulatively to the cent; the fee on the last exit.
  let before = 0;
  let done = 0;
  const exitFills: EntryFill[] = exits.map((e, i) => {
    done += e.lots;
    const upTo = i === exits.length - 1 ? commission : cents((commission * done) / lots);
    const share = cents(upTo - before);
    before = upTo;
    return { time: e.time, side: close, price: e.price, lots: e.lots, commission: share, fee: i === exits.length - 1 ? fee : 0 };
  });
  const form: EntryForm = {
    instrument: ctx.instrument,
    fills: [{ time: row.openTime, side: open, price: row.entry, lots, commission: 0, fee: 0 }, ...exitFills],
    stop: row.stop,
    // A target on the loss side is left out (no planned R), so the trade still saves (the row warns).
    target: finite(row.target) && row.target > 0 && (row.direction === "long" ? row.target > row.entry : row.target < row.entry) ? row.target : null,
    hasModel: true,
    noStop: false,
    missed: false,
    planned: { time: row.openTime, side: open, entry: row.entry },
  };
  return { form, sizing: { lots, kind, balanceUsed, commission, fee, costSource: override !== null ? "session" : "instrument", riskPct, aboveSessionRisk }, problem: null };
}

/**
 * The row's MAE and MFE against its fills (Q6 on every fill, Q129): the entry, each partial exit and the
 * last exit. `ok` with no excursion; `null` while a price the check needs is missing.
 */
export function quickExcursionCheck(row: QuickEntryRow): ExcursionCheck | null {
  if (!row.excursion) return { ok: true };
  const exits = [...(row.partials ?? []).map((p) => p.price), row.exit];
  if (row.entry === null || exits.some((p) => p === null || !(p > 0)) || !(row.entry > 0)) return null;
  const { mae, mfe } = row.excursion;
  if (!(mae > 0) || !(mfe > 0) || !Number.isFinite(mae) || !Number.isFinite(mfe)) return null;
  return checkExcursionFills({ direction: row.direction, entries: [row.entry], exits: exits as number[], mae, mfe });
}
