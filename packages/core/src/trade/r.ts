/**
 * R maths.
 *
 * - R is after commission and swap (CLAUDE.md non-negotiable 2; feature-parity.md "Metric
 *   definitions": Realized R = net P&L ÷ trade risk).
 * - Trade risk = SL pips × lots × pip value per lot (risk_management.md §1 lot-size formula,
 *   rearranged). Costs are not part of the risk, so a full stop-out is slightly worse than −1R.
 * - R is never blank (design-direction.md §3): a missing or invalid stop returns a reason.
 */

import { validateStop, type Direction, type StopRejection } from "./stop";

/** Default breakeven band, ±R. master-plan.md §1 (Accounts): per account, default ±0.1R. */
export const DEFAULT_BREAKEVEN_R = 0.1;

/** Guards the inclusive ±threshold boundary against floating-point noise. */
const EPSILON = 1e-9;

export interface Costs {
  /** Gross P&L in account currency, before costs. */
  readonly grossPnl: number;
  /** Commission charged, as a positive amount (80 for "$80 commission"). A negative value throws. */
  readonly commission: number;
  /** Swap charged, as a positive amount; a swap credit is negative. */
  readonly swap: number;
}

/** Net P&L = gross − commission − swap. */
export function netPnl({ grossPnl, commission, swap }: Costs): number {
  for (const [name, value] of Object.entries({ grossPnl, commission, swap })) {
    if (!Number.isFinite(value)) throw new RangeError(`${name} must be a finite number`);
  }
  // A commission is never a credit. A negative one means the caller passed the signed amount
  // from a broker file, which would silently inflate R.
  if (commission < 0) throw new RangeError("commission must be passed as a positive cost");
  return grossPnl - commission - swap;
}

export interface RInput extends Costs {
  readonly direction: Direction;
  readonly entry: number;
  readonly stop: number | null | undefined;
  readonly lots: number;
  /** Price size of one pip, e.g. 0.0001 for EUR/USD and USD/CAD. */
  readonly pipSize: number;
  /** Value of one pip for one lot, in account currency. */
  readonly pipValuePerLot: number;
}

export type RResult =
  | {
      readonly kind: "ok";
      /** Realized R, net of commission and swap. */
      readonly r: number;
      /** R before costs, for display next to the net figure. */
      readonly grossR: number;
      /** Costs expressed in R (commission + swap). */
      readonly costR: number;
      /** Trade risk in account currency. */
      readonly risk: number;
      readonly stopPips: number;
      readonly netPnl: number;
    }
  | { readonly kind: "no-stop" }
  | { readonly kind: "invalid-stop"; readonly reason: Exclude<StopRejection, "no-stop"> };

const positive = (n: number, name: string) => {
  if (!Number.isFinite(n) || n <= 0) throw new RangeError(`${name} must be a positive number`);
};

export function computeR(input: RInput): RResult {
  // Stop first: a trade without a usable stop always gets its reason, whatever else is wrong.
  const stop = validateStop(input.direction, input.entry, input.stop);
  if (!stop.ok) return stop.reason === "no-stop" ? { kind: "no-stop" } : { kind: "invalid-stop", reason: stop.reason };

  positive(input.lots, "lots");
  positive(input.pipSize, "pipSize");
  positive(input.pipValuePerLot, "pipValuePerLot");

  const stopPips = stop.distance / input.pipSize;
  const risk = stopPips * input.lots * input.pipValuePerLot;
  const net = netPnl(input);
  return {
    kind: "ok",
    r: net / risk,
    grossR: input.grossPnl / risk,
    costR: (input.commission + input.swap) / risk,
    risk,
    stopPips,
    netPnl: net,
  };
}

/** Breakeven = within ±threshold R, boundary included (approved in the Phase 1A plan, 15 Nov 2026). */
export function isBreakeven(r: number, thresholdR: number = DEFAULT_BREAKEVEN_R): boolean {
  if (!Number.isFinite(r)) throw new RangeError("r must be a finite number");
  if (!Number.isFinite(thresholdR) || thresholdR < 0) throw new RangeError("thresholdR must be zero or more");
  return Math.abs(r) <= thresholdR + EPSILON;
}
