/**
 * Add trade (design-direction §2.5): a typed trade's values and what follows from them, on the
 * user's own instrument and settings (Phase 4A; moved from the lab's `trade-entry.ts`).
 *
 * - Required to save (Ikram, 19 Nov 2026): the pair, an entry and an exit fill, a stop (or "No stop"
 *   ticked) and the model, unless the caller allows a trade with no model (a discretionary trade, Q101).
 * - Fills are wall times in the user's time zone; a time inside a skipped DST hour is refused.
 * - Risk uses the pip value at entry; each exit's profit converts at that exit's rate, like cTrader
 *   (Ikram, 19 Nov 2026).
 * - A pip value in another currency than the account's gives no R and no P&L, so the trade can't be
 *   saved until a pip value in that currency exists (Q115, Ikram, 26 Nov 2026). An imported trade
 *   keeps the file's P&L and only lacks R.
 * - A missed trade is planned only: planned entry, stop, target and time, no fills, no R.
 */

import type { Instrument, TradingSettings } from "../settings/types";
import { parseWallTime } from "../time/zones";
import { deriveSession, deriveWindow } from "./derive";
import { pipValueCurrency, pipValueFor, rateInto, type CurrencyRates } from "./pip";
import { computeR, type RResult } from "./r";
import { validateStop, type Direction, type StopRejection } from "./stop";

export type FillSide = "Buy" | "Sell";

export interface EntryFill {
  /** "YYYY-MM-DDTHH:MM" or with seconds, in the user's time zone. */
  readonly time: string;
  readonly side: FillSide;
  readonly price: number | null;
  readonly lots: number | null;
  /** Positive. */
  readonly commission: number;
  /** Positive. */
  readonly fee: number;
  /** Swap on this fill, signed: a charge is positive, a credit negative (Q122). Absent = 0. */
  readonly swap?: number;
}

export interface EntryForm {
  readonly instrument: Pick<Instrument, "symbol" | "pipSize" | "pipValue"> | null;
  readonly fills: readonly EntryFill[];
  readonly stop: number | null;
  readonly target: number | null;
  /** A model is chosen. */
  readonly hasModel: boolean;
  /** Saved with the No stop flag (and no R) instead of a stop. */
  readonly noStop: boolean;
  /** A trade not taken: planned entry, stop and target, no fills. */
  readonly missed: boolean;
  readonly planned: { readonly time: string; readonly side: FillSide; readonly entry: number | null };
}

export interface EntryContext {
  /** The account's currency, for the pip value (Q115). */
  readonly accountCurrency: string;
  readonly settings: Pick<TradingSettings, "timeZone" | "anchorZone" | "sessions" | "executionWindows">;
  /** A trade must name a model to be saved (false for a discretionary trade, Q101). Default true. */
  readonly requireModel?: boolean;
  /** A backtest session's fixed rates into the account's currency (V1.2 P0-4); live trades pass none. */
  readonly rates?: CurrencyRates;
  /**
   * The zone the form's times are written in, when it isn't yours: a backtest session's chart zone
   * (V1.2 P1, 0032). Session and window still come from the instant, on your settings. Default: yours.
   */
  readonly readZone?: string;
}

export interface EntryDerived {
  readonly direction: Direction | null;
  readonly entry: number | null;
  readonly exit: number | null;
  readonly lots: number;
  readonly exitLots: number;
  readonly grossPips: number | null;
  readonly gross: number | null;
  readonly commission: number;
  readonly fees: number;
  /** Swap, signed: a charge is positive, a credit negative (Q122). */
  readonly swap: number;
  readonly net: number | null;
  /** Null until there are enough fills to compute, and when the pip value is in another currency. */
  readonly r: RResult | null;
  /** Set when the instrument's pip value is not in the account's currency, so there is no R (Q115). */
  readonly pipValueNeeded: { readonly currency: string; readonly instrumentCurrency: string } | null;
  readonly stopCheck: { readonly ok: true } | { readonly ok: false; readonly reason: StopRejection } | null;
  readonly plannedR: number | null;
  /** Entry and exit lots agree (a partly closed trade cannot be saved as one trade). */
  readonly lotsMatch: boolean;
  /** The open instant (the first fill, or the planned time of a missed trade). */
  readonly openedAt: Date | null;
  readonly window: string | null;
  readonly session: string | null;
  /** Indexes of fills whose time a clock change skipped (bad data); -1 = the planned time. */
  readonly skippedTimes: readonly number[];
  /** Indexes of fills whose time is not a date and time; -1 = the planned time. */
  readonly malformedTimes: readonly number[];
  readonly missing: readonly string[];
}

/** A price, lot size or amount the form can use: finite and above zero, else null (half-typed input never throws). */
export const positive = (v: number | null | undefined): number | null => (v !== null && v !== undefined && Number.isFinite(v) && v > 0 ? v : null);

const cost = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);

interface Timed {
  readonly fill: EntryFill;
  readonly at: Date;
}

const weighted = (fills: readonly Timed[]) => {
  const lots = fills.reduce((a, f) => a + f.fill.lots!, 0);
  return lots ? fills.reduce((a, f) => a + f.fill.price! * f.fill.lots!, 0) / lots : null;
};

export function deriveEntry(form: EntryForm, ctx: EntryContext): EntryDerived {
  const zone = ctx.readZone ?? ctx.settings.timeZone;
  const skippedTimes: number[] = [];
  const malformedTimes: number[] = [];
  const timed: Timed[] = [];
  if (!form.missed) {
    form.fills.forEach((fill, i) => {
      if (!fill.time) return;
      const parsed = parseWallTime(fill.time, zone);
      if (!parsed.ok) {
        // Never dropped silently: a fill left out could flip the direction (rules-auditor, 26 Nov).
        (parsed.reason === "skipped" ? skippedTimes : malformedTimes).push(i);
        return;
      }
      if (positive(fill.price) !== null && positive(fill.lots) !== null) timed.push({ fill, at: parsed.at });
    });
  }
  // Fills sorted by time: the earliest fill opens the trade, whatever order the rows were typed in.
  timed.sort((x, y) => x.at.getTime() - y.at.getTime());
  const first = timed[0];
  // A missed trade ignores any leftover fills: direction comes from the planned side.
  const direction: Direction | null = form.missed ? (form.planned.side === "Buy" ? "long" : "short") : first ? (first.fill.side === "Buy" ? "long" : "short") : null;
  const opening = first ? timed.filter((f) => f.fill.side === first.fill.side) : [];
  const closing = first ? timed.filter((f) => f.fill.side !== first.fill.side) : [];
  const entry = form.missed ? positive(form.planned.entry) : weighted(opening);
  const exit = weighted(closing);
  const lots = opening.reduce((a, f) => a + f.fill.lots!, 0);
  const exitLots = closing.reduce((a, f) => a + f.fill.lots!, 0);
  const lotsMatch = Math.abs(lots - exitLots) < 1e-9;
  const sign = direction === "short" ? -1 : 1;

  const instrument = form.instrument;
  const quoteDivided = instrument?.pipValue.kind === "quoteDivided";
  const pipValueAt = (rate: number) => (instrument ? pipValueFor(instrument, ctx.accountCurrency, quoteDivided ? rate : undefined, ctx.rates) : null);
  const pipValue = entry !== null ? pipValueAt(entry) : null;
  const pipValueNeeded =
    instrument && rateInto(pipValueCurrency(instrument), ctx.accountCurrency, ctx.rates) === null
      ? { currency: ctx.accountCurrency.trim().toUpperCase(), instrumentCurrency: pipValueCurrency(instrument) }
      : null;
  const pipSize = instrument?.pipSize ?? null;
  const grossPips = entry !== null && exit !== null && pipSize ? (sign * (exit - entry)) / pipSize : null;
  const gross =
    entry !== null && pipSize && pipValue !== null && closing.length
      ? closing.reduce((a, f) => a + ((sign * (f.fill.price! - entry)) / pipSize) * f.fill.lots! * pipValueAt(f.fill.price!)!, 0)
      : null;
  const commission = timed.reduce((a, f) => a + cost(f.fill.commission), 0);
  const fees = timed.reduce((a, f) => a + cost(f.fill.fee), 0);
  // Swap is signed and never zeroed: a credit lowers the costs (Q122; R is after all costs).
  const swap = timed.reduce((a, f) => a + (Number.isFinite(f.fill.swap ?? 0) ? (f.fill.swap ?? 0) : 0), 0);
  const net = gross !== null ? gross - commission - fees - swap : null;
  // "No stop" ignores any stop still in the field.
  const stop = form.noStop ? null : positive(form.stop);
  const stopCheck = direction && entry !== null ? validateStop(direction, entry, stop) : null;
  const r =
    !form.missed && direction && entry !== null && gross !== null && pipValue !== null && pipSize && lotsMatch
      ? computeR({ direction, entry, stop, lots, pipSize, pipValuePerLot: pipValue, grossPnl: gross, commission: commission + fees, swap })
      : null;
  const target = positive(form.target);
  const targetOk = target !== null && entry !== null && direction !== null && (direction === "long" ? target > entry : target < entry);
  const plannedR = entry !== null && stop !== null && targetOk && stopCheck?.ok ? Math.abs(target! - entry) / Math.abs(entry - stop) : null;

  const plannedAt = form.missed && form.planned.time ? parseWallTime(form.planned.time, zone) : null;
  if (plannedAt && !plannedAt.ok) (plannedAt.reason === "skipped" ? skippedTimes : malformedTimes).push(-1);
  const openedAt = form.missed ? (plannedAt?.ok ? plannedAt.at : null) : (first?.at ?? null);

  const missing: string[] = [];
  if (!instrument) missing.push("Pair");
  if (form.missed) {
    if (!openedAt || entry === null) missing.push("Planned entry and time");
  } else {
    if (!opening.length) missing.push("An entry fill");
    if (!closing.length) missing.push("An exit fill");
    if (opening.length && closing.length && !lotsMatch) missing.push("Exit lots equal to entry lots");
  }
  if (skippedTimes.length) missing.push("A time your clock shows (a clock change skipped it)");
  if (malformedTimes.length) missing.push("A date and time as YYYY-MM-DD HH:MM");
  // Without a pip value in the account's currency the fills can't be priced, so there is no P&L
  // either: a typed trade can't be saved until one exists (Q115; rules-auditor, 26 Nov 2026).
  // A missed trade is never priced, so it needs no pip value.
  if (pipValueNeeded && !form.missed) missing.push(`A pip value in ${pipValueNeeded.currency} for this pair (Settings → Instruments)`);
  // cTrader writes commission as a negative number: a cost typed that way must not be read as 0 (R would rise).
  if (!form.missed && form.fills.some((f) => (Number.isFinite(f.commission) && f.commission < 0) || (Number.isFinite(f.fee) && f.fee < 0)))
    missing.push("Commission and fees as positive amounts");
  if (!form.noStop && stop === null) missing.push("Stop (or tick No stop)");
  if (!form.noStop && stop !== null && stopCheck && !stopCheck.ok) missing.push("A stop on the loss side of entry (or tick No stop)");
  if (target !== null && entry !== null && !targetOk) missing.push("A target on the profit side of entry");
  if ((ctx.requireModel ?? true) && !form.hasModel) missing.push("Model");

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
    swap,
    net,
    r,
    pipValueNeeded,
    stopCheck: stopCheck ? (stopCheck.ok ? { ok: true } : { ok: false, reason: stopCheck.reason }) : null,
    plannedR,
    lotsMatch,
    openedAt,
    window: openedAt ? deriveWindow(openedAt, ctx.settings) : null,
    session: openedAt ? deriveSession(openedAt, ctx.settings) : null,
    skippedTimes,
    malformedTimes,
    missing,
  };
}
