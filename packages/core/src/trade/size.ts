/**
 * Position size (V1.1 P1-4, v1-trader-review F1): the lots for a planned trade from your Risk per trade,
 * the balance, the entry, the stop and the instrument's pip value. No price feed: everything comes from
 * your settings and what you type.
 *
 * - Lots are **rounded down** to the instrument's size step (0.01 lot, 1 contract…; V1.2 P0-2), so the trade never risks more than the % you set (the same rule
 *   quick entry sizes backtest trades with). Costs are not in the sizing; R stays after costs when saved.
 * - When even the instrument's minimum size risks more than the %, the answer is that minimum with `aboveRisk` (a warning, never a
 *   block, as Q185).
 * - A stop that isn't on the loss side, or no pip value in the account's currency (Q115), gives a problem
 *   and no lots: nothing is guessed.
 */

import { instrumentSpec, type Instrument } from "../settings/types";
import { floorToStep } from "./costs";
import { pipValueFor, type CurrencyRates } from "./pip";
import { validateStop } from "./stop";

export interface PositionSizeInput {
  readonly direction: "long" | "short";
  readonly entry: number;
  readonly stop: number;
  /** % of the balance to risk (your Risk per trade, or a discretionary cap). */
  readonly riskPct: number;
  /** The balance the % is of (the account's balance now). */
  readonly balance: number;
  readonly instrument: Pick<Instrument, "symbol" | "pipSize" | "pipValue" | "sizeStep" | "minSize">;
  readonly accountCurrency: string;
  /** A backtest session's fixed rates (V1.2 P0-4); live trades pass none. */
  readonly rates?: CurrencyRates;
}

export type PositionSizeProblem = "entry" | "stop" | "risk" | "balance" | "pip-value";

export type PositionSize =
  | {
      readonly ok: true;
      readonly lots: number;
      readonly stopPips: number;
      /** What the lots risk, in money and % of the balance (before costs). */
      readonly risk: number;
      readonly riskPct: number;
      /** The money the % allows. */
      readonly allowed: number;
      /** The instrument's minimum size already risks more than the %: the stop is too wide for the balance. */
      readonly aboveRisk: boolean;
    }
  | { readonly ok: false; readonly problem: PositionSizeProblem };

export const SIZE_STEP_LOTS = 0.01;

const finite = (n: number) => Number.isFinite(n);

export function positionSize(input: PositionSizeInput): PositionSize {
  const { direction, entry, stop, riskPct, balance, instrument, accountCurrency } = input;
  if (!finite(entry) || entry <= 0) return { ok: false, problem: "entry" };
  if (!finite(stop) || stop <= 0 || !validateStop(direction, entry, stop).ok) return { ok: false, problem: "stop" };
  if (!finite(riskPct) || riskPct <= 0) return { ok: false, problem: "risk" };
  if (!finite(balance) || balance <= 0) return { ok: false, problem: "balance" };
  const perLot = pipValueFor(instrument, accountCurrency, entry, input.rates);
  if (perLot === null || !(perLot > 0)) return { ok: false, problem: "pip-value" };

  const stopPips = Math.abs(entry - stop) / instrument.pipSize;
  const allowed = (balance * riskPct) / 100;
  const { sizeStep, minSize } = instrumentSpec(instrument);
  let lots = floorToStep(allowed / (stopPips * perLot), sizeStep);
  const aboveRisk = lots < minSize;
  if (aboveRisk) lots = minSize;
  const risk = lots * stopPips * perLot;
  return { ok: true, lots, stopPips, risk, riskPct: (risk / balance) * 100, allowed, aboveRisk };
}
