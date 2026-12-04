/**
 * Quick entry for bar replay (Phase 6): turns a backtest row (times, direction, entry, stop, target,
 * exit) into a core `EntryForm` with one entry fill and one exit fill, so `deriveEntry` and
 * `tradePayload` work unchanged and R stays after costs (non-negotiable 2).
 *
 * - **Lots** = balance × the session's risk % ÷ (stop pips × pip value per lot), rounded down to
 *   0.01 lot, so the risk never exceeds the session's risk % (the fixture month's $1,000 cap is not used).
 * - **Commission** = the session's cost per lot × lots, booked on the exit fill as a cTrader file books
 *   it on the closing deal.
 * - **Guardrail 1:** with no balance (or one at or below 0) the trade is sized on a notional 10,000;
 *   with no risk % (or 0) it is 1.00 lot. Lots are never 0: a stop so wide that the rounding gives 0
 *   uses 0.01 lot and says so.
 * - **Pip value (Q115):** a pip value in another currency than the account's gives no sizing and no
 *   form, so the row can't be saved until one exists.
 * - **Q183:** `balanceUsed` is the balance the trade was sized on (the account's, else the notional
 *   one); the grading panel checks the risk cap against it.
 */

import type { Instrument } from "../settings/types";
import type { EntryForm, FillSide } from "../trade/entry";
import { pipValueFor } from "../trade/pip";
import { validateStop, type Direction } from "../trade/stop";
import { parseWallTime } from "../time/zones";

export const NOTIONAL_BALANCE = 10_000;
export const FALLBACK_LOTS = 1;
export const MIN_LOTS = 0.01;

export interface QuickEntryRow {
  /** Wall times in the user's zone, "YYYY-MM-DDTHH:MM" (or with seconds): the replayed market times. */
  readonly openTime: string;
  readonly closeTime: string;
  readonly direction: Direction;
  readonly entry: number | null;
  readonly stop: number | null;
  readonly target: number | null;
  readonly exit: number | null;
}

export interface QuickEntrySession {
  /** % of the balance risked per trade; null or 0 = sized at 1.00 lot. */
  readonly riskPct: number | null;
  /** Round-turn cost per lot, in the account's currency, ≥ 0. */
  readonly commissionPerLot: number;
}

export interface QuickEntryContext {
  readonly instrument: Pick<Instrument, "symbol" | "pipSize" | "pipValue">;
  readonly accountCurrency: string;
  /** The account's balance before the trade, or null when unknown. */
  readonly balance: number | null;
}

export type SizingKind = "risk" | "notional" | "fixed" | "minimum";

export interface QuickEntrySizing {
  readonly lots: number;
  /** "risk": on the account's balance; "notional": on 10,000; "fixed": 1.00 lot; "minimum": 0.01 lot. */
  readonly kind: SizingKind;
  /** The balance the trade was sized on (Q183): the account's, else the notional 10,000. */
  readonly balanceUsed: number;
  readonly commission: number;
  /** The risk these lots take, in % of `balanceUsed` (before costs). */
  readonly riskPct: number;
  /**
   * Q185 (Ikram, 2 Dec 2026): the trade saves, with a warning, when the lots risk more than the
   * session's risk % (0.01 lot on a very wide stop). The preview also warns when `riskPct` is above
   * your cap (the 1.00-lot fallback); the grade then reads Rule break (Q120).
   */
  readonly aboveSessionRisk: boolean;
}

/** "times": a time that doesn't read as a wall time, or a close before the open. */
export type QuickEntryProblem = "times" | "prices" | "stop" | "pip-value" | "cost";

export interface QuickEntryResult {
  readonly form: EntryForm | null;
  readonly sizing: QuickEntrySizing | null;
  readonly problem: QuickEntryProblem | null;
}

const finite = (v: number | null): v is number => v !== null && Number.isFinite(v);
const cents = (v: number): number => Math.round(v * 100) / 100;
/** Rounded down to 0.01 lot, with a little slack for binary fractions (0.29 × 100 = 28.999…). */
const floorLots = (v: number): number => Math.floor(v * 100 + 1e-9) / 100;

export function quickEntryForm(row: QuickEntryRow, session: QuickEntrySession, ctx: QuickEntryContext): QuickEntryResult {
  const none = (problem: QuickEntryProblem): QuickEntryResult => ({ form: null, sizing: null, problem });
  if (!finite(session.commissionPerLot) || session.commissionPerLot < 0) return none("cost");
  // Wall times in one zone keep their order in UTC, so the user's zone isn't needed to order them;
  // deriveEntry still reads them in that zone (skipped and repeated hours are refused there).
  const opened = parseWallTime(row.openTime, "UTC");
  const closed = parseWallTime(row.closeTime, "UTC");
  if (!opened.ok || !closed.ok || closed.at.getTime() < opened.at.getTime()) return none("times");
  if (!finite(row.entry) || !finite(row.exit) || row.entry <= 0 || row.exit <= 0) return none("prices");
  if (!finite(row.stop) || row.stop <= 0) return none("stop");
  // The same check deriveEntry makes, so a stop it would refuse is never sized.
  if (!validateStop(row.direction, row.entry, row.stop).ok) return none("stop");

  const perLot = pipValueFor(ctx.instrument, ctx.accountCurrency, row.entry);
  if (perLot === null || !(perLot > 0)) return none("pip-value");

  const ownBalance = finite(ctx.balance) && ctx.balance > 0 ? ctx.balance : null;
  const balanceUsed = ownBalance ?? NOTIONAL_BALANCE;
  let lots: number;
  let kind: SizingKind;
  if (!finite(session.riskPct) || session.riskPct <= 0) {
    lots = FALLBACK_LOTS;
    kind = "fixed";
  } else {
    const pips = Math.abs(row.entry - row.stop) / ctx.instrument.pipSize;
    lots = floorLots((balanceUsed * session.riskPct) / 100 / (pips * perLot));
    kind = ownBalance === null ? "notional" : "risk";
    if (lots < MIN_LOTS) {
      lots = MIN_LOTS;
      kind = "minimum";
    }
  }
  const commission = cents(session.commissionPerLot * lots);
  const stopPips = Math.abs(row.entry - row.stop) / ctx.instrument.pipSize;
  const riskPct = ((lots * stopPips * perLot) / balanceUsed) * 100;
  const aboveSessionRisk = kind === "minimum" && finite(session.riskPct) && riskPct > session.riskPct;
  const [open, close]: [FillSide, FillSide] = row.direction === "long" ? ["Buy", "Sell"] : ["Sell", "Buy"];
  const form: EntryForm = {
    instrument: ctx.instrument,
    fills: [
      { time: row.openTime, side: open, price: row.entry, lots, commission: 0, fee: 0 },
      { time: row.closeTime, side: close, price: row.exit, lots, commission, fee: 0 },
    ],
    stop: row.stop,
    // A target on the loss side is left out (no planned R), so the trade still saves (the row warns).
    target: finite(row.target) && row.target > 0 && (row.direction === "long" ? row.target > row.entry : row.target < row.entry) ? row.target : null,
    hasModel: true,
    noStop: false,
    missed: false,
    planned: { time: row.openTime, side: open, entry: row.entry },
  };
  return { form, sizing: { lots, kind, balanceUsed, commission, riskPct, aboveSessionRisk }, problem: null };
}
