/**
 * Drawdown on the realised balance (Ikram, 19 Nov 2026, feature-parity "Drawdown"):
 * - drawdown = (peak equity − current) ÷ peak; max = the deepest; average = the mean of each
 *   episode's depth (an episode runs from a new peak to the next new peak; one not yet recovered
 *   counts);
 * - daily = the worst cumulative realised net P&L during the day ÷ the day's starting balance,
 *   against the user's daily stop;
 * - P&L is realised only at exit fills: half the round-turn commission at the entry fill and half
 *   with each exit's share of the lots, as cTrader charges it.
 * Percentages are ≤ 0. The R depth sums only the trades with an R; a fall made only of trades with
 * no R has no R depth (null, never 0R), and the average R is over the episodes that have one.
 */

import { sumAmount, ZERO_AMOUNT, type StatAmount } from "./period";

/** A drawdown depth: R is null when no trade in the fall has an R (its money fall is real, its R is not 0R). */
export interface DrawdownDepth {
  readonly r: number | null;
  readonly money: number;
  readonly pips: number;
}

export interface DrawdownPoint {
  /** What the point is called in an episode ("5 Nov", a trade id…). */
  readonly label: string;
  /** The trade's net: R (null for a trade with no R), money and pips. */
  readonly amount: { readonly r: number | null; readonly money: number; readonly pips: number };
}

export interface DrawdownEpisode {
  /** Label of the peak the episode starts from (`startLabel` for the starting balance). */
  readonly from: string;
  readonly trough: string;
  /** Label of the next new peak; null while the episode is still open. */
  readonly to: string | null;
  /** The fall from the peak, ≤ 0. */
  readonly depth: DrawdownDepth;
  readonly pct: number;
}

export interface Drawdown {
  /** The deepest fall, ≤ 0. */
  readonly max: DrawdownDepth;
  /** Of the peak equity, ≤ 0. */
  readonly maxPct: number;
  readonly from: string;
  /** Label of the deepest point. */
  readonly trough: string;
  readonly episodes: readonly DrawdownEpisode[];
  /** Mean of the episodes' depth (R over the episodes that have an R); null with no episode. */
  readonly average: { readonly amount: DrawdownDepth; readonly pct: number } | null;
}

/** Drawdown over trades in close order, from the starting balance. */
export function maxDrawdown(points: readonly DrawdownPoint[], startingBalance: number, startLabel = "Start"): Drawdown {
  if (!(Number.isFinite(startingBalance) && startingBalance > 0)) throw new RangeError("startingBalance must be above 0");
  let cum: StatAmount = ZERO_AMOUNT;
  let peak = { cum: ZERO_AMOUNT, balance: startingBalance, label: startLabel };
  // Trades with an R since the peak: with none, the fall has no R depth.
  let rTrades = 0;
  let open: { from: string; trough: string; depth: DrawdownDepth; pct: number } | null = null;
  const episodes: DrawdownEpisode[] = [];
  for (const p of points) {
    cum = sumAmount([cum, { r: p.amount.r ?? 0, money: p.amount.money, pips: p.amount.pips }]);
    if (p.amount.r !== null) rTrades++;
    const balance = startingBalance + cum.money;
    if (balance > peak.balance) {
      if (open) episodes.push({ ...open, to: p.label });
      open = null;
      peak = { cum, balance, label: p.label };
      rTrades = 0;
      continue;
    }
    const depth = { r: rTrades ? cum.r - peak.cum.r : null, money: cum.money - peak.cum.money, pips: cum.pips - peak.cum.pips };
    const pct = ((balance - peak.balance) / peak.balance) * 100;
    if (pct < 0 && (!open || pct < open.pct)) open = { from: peak.label, trough: p.label, depth, pct };
  }
  if (open) episodes.push({ ...open, to: null });
  // The deepest episode by % of peak equity; its R and money depth are reported with it.
  const deepest = [...episodes].sort((a, b) => a.pct - b.pct)[0];
  const n = episodes.length;
  const withR = episodes.flatMap((e) => (e.depth.r === null ? [] : [e.depth.r]));
  return {
    max: deepest?.depth ?? ZERO_AMOUNT,
    maxPct: deepest?.pct ?? 0,
    from: deepest?.from ?? startLabel,
    trough: deepest?.trough ?? startLabel,
    episodes,
    average: n
      ? {
          amount: {
            r: withR.length ? withR.reduce((a, b) => a + b, 0) / withR.length : null,
            money: episodes.reduce((a, e) => a + e.depth.money, 0) / n,
            pips: episodes.reduce((a, e) => a + e.depth.pips, 0) / n,
          },
          pct: episodes.reduce((a, e) => a + e.pct, 0) / n,
        }
      : null,
  };
}

/** Recovery factor = net profit ÷ |max realised drawdown|, in money (19 Nov 2026); null with no drawdown. */
export function recoveryFactor(netMoney: number, drawdown: Pick<Drawdown, "max">): number | null {
  if (drawdown.max.money === 0) return null;
  return netMoney / Math.abs(drawdown.max.money);
}

export interface RealisedTrade {
  /** Round-turn commission, positive. */
  readonly commission: number;
  /** Lots opened. */
  readonly lots: number;
  /** The trade's fills in time order: the entry (gross null) and each exit with its lots and gross P&L. */
  readonly fills: readonly { readonly lots: number; readonly gross: number | null }[];
}

/** Cumulative realised net P&L at each fill of the trades, in order. The last point equals their net. */
export function realisedPath(trades: readonly RealisedTrade[]): number[] {
  let cum = 0;
  const points: number[] = [];
  for (const t of trades) {
    const half = t.commission / 2;
    for (const f of t.fills) {
      if (f.gross === null) cum -= half;
      else cum += f.gross - half * (f.lots / t.lots);
      points.push(cum);
    }
  }
  return points;
}

export interface DailyDrawdown {
  readonly day: string;
  /** Balance before the day's first trade. */
  readonly startBalance: number;
  /** Worst cumulative realised net P&L during the day, ≤ 0. */
  readonly worst: number;
  /** ÷ the day's starting balance × 100, ≤ 0. */
  readonly pct: number;
}

export interface DailyDrawdowns {
  /** Trading days (at least one closed trade), in the order given. */
  readonly days: readonly DailyDrawdown[];
  /** The worst day; null with no trading day. */
  readonly max: DailyDrawdown | null;
  /** Mean over all trading days, winning days included (Q53); null with none. */
  readonly averagePct: number | null;
  /** The user's daily stop, ≤ 0; null when it is off. */
  readonly dailyStopPct: number | null;
}

export function dailyDrawdowns(
  days: readonly { readonly day: string; readonly startBalance: number; readonly trades: readonly RealisedTrade[] }[],
  dailyStopPct: number | null,
): DailyDrawdowns {
  const out = days
    .filter((d) => d.trades.length > 0)
    .map((d) => {
      const worst = Math.min(0, ...realisedPath(d.trades));
      return { day: d.day, startBalance: d.startBalance, worst, pct: (worst / d.startBalance) * 100 };
    });
  return {
    days: out,
    max: out.length ? [...out].sort((a, b) => a.pct - b.pct)[0]! : null,
    averagePct: out.length ? out.reduce((a, d) => a + d.pct, 0) / out.length : null,
    dailyStopPct,
  };
}
