/**
 * Buffers (3R-ii-b, UX review A9): how much an account can still lose before a firm limit, in the
 * account's money and in R. Only the floors from `limits.ts` decide where a limit is; this file
 * adds no money maths of its own.
 *
 * 1R is your Risk per trade (Settings → Risk) of the account's balance now (Ikram, 26 Nov 2026,
 * D3). With Risk per trade off there is no R, and the buffer is in money only.
 *
 * "R left" counts units of risk, not losing trades: a full stop costs a little more than 1R once
 * commission is added (about 1.05R in the fixture month), so 5R left is just under five full stops.
 * Risk per trade is the cap; a discretionary trade or the drawdown cut risks less (to confirm with
 * Ikram at Checkpoint A, 3R-ii-b).
 */

import { floorStatus, type FloorResult } from "./limits";

export type BufferResult =
  | {
      readonly status: "ok";
      /** Equity minus the floor, never below zero. */
      readonly money: number;
      /** `money` in R, or null when there is no 1R (Risk per trade off). */
      readonly r: number | null;
      /** At or below the floor (exactly on it counts, Q85). */
      readonly hit: boolean;
    }
  /** The floor can't be placed yet (needs live equity, or the limit is above the base balance). */
  | { readonly status: Exclude<FloorResult["status"], "ok"> }
  /** Equity isn't known, so nothing can be said about what is left. */
  | { readonly status: "unknown" };

/** 1R in money: Risk per trade % of the balance. Null when Risk per trade is off or there is no balance. */
export function oneR(maxRiskPct: number | null, balance: number): number | null {
  if (maxRiskPct === null || !Number.isFinite(maxRiskPct) || maxRiskPct <= 0) return null;
  if (!Number.isFinite(balance) || balance <= 0) return null;
  return (balance * maxRiskPct) / 100;
}

/** What is left above one floor. */
export function bufferLeft(floor: FloorResult, equity: number | null | undefined, r: number | null): BufferResult {
  if (floor.status !== "ok") return { status: floor.status };
  const state = floorStatus(equity, floor.floor);
  if (state === "unknown") return { status: "unknown" };
  const money = state === "hit" ? 0 : (equity as number) - floor.floor;
  return { status: "ok", money, r: r === null || r <= 0 ? null : money / r, hit: state === "hit" };
}

export interface Buffers {
  /** Null when the account has no daily loss limit. */
  readonly daily: BufferResult | null;
  /** Null when the account has no max loss limit. */
  readonly max: BufferResult | null;
  /** 1R in money, or null (Risk per trade off). */
  readonly oneR: number | null;
  /**
   * What can still be lost today (UX review A9): the smaller of the two buffers, and which limit
   * that is. Near the max floor, the max loss binds before the daily one. Null unless at least one
   * buffer is known; with only one known, it is that one.
   */
  readonly today: { readonly money: number; readonly r: number | null; readonly binding: "daily" | "max" } | null;
}

type Known = Extract<BufferResult, { status: "ok" }>;
const isKnown = (b: BufferResult | null): b is Known => b !== null && b.status === "ok";

function smaller(daily: BufferResult | null, max: BufferResult | null): Buffers["today"] {
  const d = isKnown(daily) ? daily : null;
  const m = isKnown(max) ? max : null;
  // A limit that can't be placed yet (needs equity, above base) leaves today unknown.
  if ((daily && !d) || (max && !m)) return null;
  if (d && m) return m.money < d.money ? { money: m.money, r: m.r, binding: "max" } : { money: d.money, r: d.r, binding: "daily" };
  if (d) return { money: d.money, r: d.r, binding: "daily" };
  if (m) return { money: m.money, r: m.r, binding: "max" };
  return null;
}

/** Daily and max loss left for one account, in money and in R. */
export function buffers({
  dailyFloor,
  maxFloor,
  equity,
  maxRiskPct,
  balance,
}: {
  readonly dailyFloor: FloorResult | null;
  readonly maxFloor: FloorResult | null;
  readonly equity: number | null | undefined;
  /** Your Risk per trade (Settings → Risk), or null when off. */
  readonly maxRiskPct: number | null;
  /** The account's closed balance now, which 1R is a % of. */
  readonly balance: number;
}): Buffers {
  const r = oneR(maxRiskPct, balance);
  const daily = dailyFloor ? bufferLeft(dailyFloor, equity, r) : null;
  const max = maxFloor ? bufferLeft(maxFloor, equity, r) : null;
  return { daily, max, oneR: r, today: smaller(daily, max) };
}
