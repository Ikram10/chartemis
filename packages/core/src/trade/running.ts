/**
 * Running P&L known from the fills alone (design-direction §3; no price data in Phase 4). At each
 * fill the price is known, so the whole position can be valued there: the realised part plus the
 * lots still open at that fill's price.
 *
 * - The first point is the entry, at minus the commission and fees (the money already spent).
 * - The last point is always the trade's stored net. The fills alone can miss part of it (a swap
 *   charged overnight, or USD/CAD converted at each exit's rate), and the stored net wins.
 */

import type { Direction } from "./stop";

export interface RunningExit {
  /** Shown on the chart's axis, e.g. "09:57:00". */
  readonly time: string;
  readonly label: string;
  readonly price: number;
  readonly lots: number;
}

export interface RunningInput {
  readonly direction: Direction;
  readonly entry: number;
  readonly entryTime: string;
  readonly lots: number;
  readonly pipSize: number;
  /** Money per pip per lot, at the entry rate. */
  readonly pipValuePerLot: number;
  /** Commission and fees, positive: the entry point starts this far below zero. */
  readonly costs: number;
  readonly exits: readonly RunningExit[];
  /** The trade's net (after commission, fees and swap): the last point. */
  readonly net: number;
}

export interface RunningPoint {
  readonly time: string;
  readonly label: string;
  /** Open plus realised money at this moment, after costs. */
  readonly money: number;
  /** Gross pips at this moment, lot-weighted. */
  readonly pips: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;

export function runningPoints({ direction, entry, entryTime, lots, pipSize, pipValuePerLot, costs, exits, net }: RunningInput): RunningPoint[] {
  if (!(lots > 0) || !(pipSize > 0) || !Number.isFinite(pipValuePerLot)) throw new RangeError("lots, pip size and pip value must be set");
  if (!exits.length) throw new RangeError("a closed trade has at least one exit");
  const sign = direction === "long" ? 1 : -1;
  const points: RunningPoint[] = [{ time: entryTime, label: "Entry", money: cents(-costs), pips: 0 }];
  let realisedMoney = 0;
  let realisedPipLots = 0;
  let remaining = lots;
  exits.forEach((e, i) => {
    const move = (sign * (e.price - entry)) / pipSize;
    realisedMoney += move * e.lots * pipValuePerLot;
    realisedPipLots += move * e.lots;
    remaining = cents(remaining - e.lots);
    const last = i === exits.length - 1;
    points.push({
      time: e.time,
      label: e.label,
      money: last ? cents(net) : cents(realisedMoney + move * remaining * pipValuePerLot - costs),
      pips: (realisedPipLots + move * remaining) / lots,
    });
  });
  return points;
}
