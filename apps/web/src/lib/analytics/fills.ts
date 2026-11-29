/**
 * A stored trade's legs as core `realisedPath` reads them (Phase 5B-ii): the realised drawdown is
 * taken fill by fill (feature-parity "Drawdown", Ikram 29 Nov 2026).
 *
 * The legs store price and lots, not money, so each exit's gross is the trade's stored gross split
 * by its share of (price move × lots). With one exit that is the gross exactly; with partial closes
 * it is exact while the pip value per lot is constant (USD-quoted pairs) and a close approximation
 * otherwise (USD/CAD converts at each exit's rate). The total always equals the stored gross. Entries
 * are taken as one opening fill (core charges half the commission there once).
 *
 * Returns null when the legs can't be read honestly (no entry, no exit, exits that don't close the
 * position, or partial closes that offset each other, where a split by price move would amplify
 * conversion noise; rules-auditor, 29 Nov): the caller then counts the trade whole at its close.
 *
 * Each fill keeps its time (`at`), so fills of overlapping trades are booked in time order.
 */
import type { RealisedTrade } from "@chartemis/core";

export interface LegRow {
  readonly side: string;
  readonly at: string;
  readonly price: number;
  readonly lots: number;
  readonly sort: number;
}

export interface FillTrade {
  readonly direction: "long" | "short";
  readonly lots: number;
  readonly gross: number;
  readonly commission: number;
}

const EPS = 1e-6;

/** A trade's fills with each fill's time (ISO), the opening fill first. */
export type TimedFills = RealisedTrade & { readonly at: readonly string[] };

export function realisedTradeOf(trade: FillTrade, legs: readonly LegRow[]): TimedFills | null {
  const opening = trade.direction === "long" ? "buy" : "sell";
  const ordered = [...legs].sort((a, b) => a.at.localeCompare(b.at) || a.sort - b.sort);
  const entries = ordered.filter((l) => l.side === opening);
  const exits = ordered.filter((l) => l.side !== opening);
  if (!entries.length || !exits.length || !(trade.lots > 0)) return null;
  const opened = entries.reduce((s, l) => s + l.lots, 0);
  const closed = exits.reduce((s, l) => s + l.lots, 0);
  if (Math.abs(opened - trade.lots) > EPS || Math.abs(closed - trade.lots) > EPS) return null;
  // An exit before the last entry would need the position's running size; count such a trade whole.
  if (exits[0]!.at < entries.at(-1)!.at) return null;
  const entry = entries.reduce((s, l) => s + l.price * l.lots, 0) / opened;
  const sign = trade.direction === "long" ? 1 : -1;
  const weights = exits.map((l) => sign * (l.price - entry) * l.lots);
  const total = weights.reduce((a, b) => a + b, 0);
  const swing = weights.reduce((a, b) => a + Math.abs(b), 0);
  // Partials that mostly cancel (one up, one down): a split by share would blow small conversion
  // differences up into large fake swings, so the trade counts whole at its close.
  if (swing > EPS && Math.abs(total) < 0.25 * swing) return null;
  // No net price move (a scratch): split by lots, so the gross (costs aside) still lands at the exits.
  const share = (i: number) => (Math.abs(total) > EPS ? weights[i]! / total : exits[i]!.lots / closed);
  return {
    commission: trade.commission,
    lots: trade.lots,
    fills: [{ lots: opened, gross: null }, ...exits.map((l, i) => ({ lots: l.lots, gross: trade.gross * share(i) }))],
    at: [entries[0]!.at, ...exits.map((l) => l.at)],
  };
}
