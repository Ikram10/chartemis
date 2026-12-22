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
  if (!(entry > 0) || !Number.isFinite(entry) || !Number.isFinite(net)) throw new RangeError("entry and net must be finite");
  if (!(costs >= 0) || !Number.isFinite(costs)) throw new RangeError("costs are a positive charge");
  if (!exits.length) throw new RangeError("a closed trade has at least one exit");
  for (const e of exits) if (!(e.price > 0) || !Number.isFinite(e.price) || !(e.lots > 0) || !Number.isFinite(e.lots)) throw new RangeError("each exit needs a price and lots");
  // A fill list that doesn't close the position can't be valued honestly: forcing the last point to
  // net would hide it (rules-auditor, 27 Nov 2026).
  const closed = exits.reduce((s, e) => s + e.lots, 0);
  if (Math.abs(closed - lots) > 1e-6) throw new RangeError(`the exits close ${closed} lots of ${lots}`);
  const sign = direction === "long" ? 1 : -1;
  const points: RunningPoint[] = [{ time: entryTime, label: "Entry", money: cents(-costs), pips: 0 }];
  let realisedMoney = 0;
  let realisedPipLots = 0;
  let remaining = lots;
  exits.forEach((e, i) => {
    const move = (sign * (e.price - entry)) / pipSize;
    realisedMoney += move * e.lots * pipValuePerLot;
    realisedPipLots += move * e.lots;
    // Down to the smallest size any market trades (0.001 crypto and finer), clear of floating-point dust.
    remaining = Math.round((remaining - e.lots) * 1e8) / 1e8;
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
