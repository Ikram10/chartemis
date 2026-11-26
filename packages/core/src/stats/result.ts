/**
 * A trade's and a day's result (feature-parity "Metric definitions").
 *
 * - Breakeven = within ±the account's threshold R, boundary included (default ±0.1R).
 * - Win, loss and breakeven are decided on unrounded net R, never on money (Q78).
 * - A trade with no R (No stop) has no result: it is left out of every result-based figure, never
 *   counted as 0R (CLAUDE.md non-negotiable 2; Phase 4A).
 */

import { DEFAULT_BREAKEVEN_R, isBreakeven } from "../trade/r";

export type TradeResult = "win" | "breakeven" | "loss";

/** The result of a net R, or null for a trade with no R. */
export function tradeResult(r: number | null, breakevenR: number = DEFAULT_BREAKEVEN_R): TradeResult | null {
  if (r === null) return null;
  if (isBreakeven(r, breakevenR)) return "breakeven";
  return r > 0 ? "win" : "loss";
}

/**
 * A day's result from its trades' net R: breakeven when the sum is within ±threshold R (Q46).
 * Trades with no R are left out; a day whose trades all lack R has no result.
 */
export function dayResult(netRs: readonly (number | null)[], breakevenR: number = DEFAULT_BREAKEVEN_R): TradeResult | null {
  const known = netRs.filter((r): r is number => r !== null);
  if (!known.length) return null;
  return tradeResult(known.reduce((a, b) => a + b, 0), breakevenR);
}
