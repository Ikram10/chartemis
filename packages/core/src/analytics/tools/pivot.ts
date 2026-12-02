/**
 * The pivot grid (Phase 5F, simplified): trades grouped by a row and a column dimension, one metric
 * per cell, each cell with its trade count (the screen greys a cell under ~10 trades).
 */

import { DEFAULT_BREAKEVEN_R } from "../../trade/r";
import { reportStats } from "../../stats/period";
import { tradeResult } from "../../stats/result";
import { tagsIn, type AnalyticsTrade } from "../trade";

export type PivotDimension =
  | { readonly kind: "symbol" | "side" | "model" | "session" | "window" | "weekday" | "hour" | "result" }
  | { readonly kind: "tag"; readonly category: string };

export type PivotMetric = "netR" | "trades" | "winRate" | "expectancy" | "profitFactor";

export interface PivotCell {
  readonly trades: number;
  /** Null when the metric can't be worked out (no R, no losses for PF). */
  readonly value: number | null;
}

export interface PivotGrid {
  readonly rows: readonly string[];
  readonly cols: readonly string[];
  /** cells[row][col]. */
  readonly cells: readonly (readonly PivotCell[])[];
  readonly rowTotals: readonly PivotCell[];
  readonly colTotals: readonly PivotCell[];
  readonly total: PivotCell;
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const NONE = "None";

/** A trade's values on a dimension (a tag dimension can give several: the trade counts in each). */
export function valuesOf(t: AnalyticsTrade, d: PivotDimension, modelName: (id: string | null) => string, breakevenR: number): string[] {
  switch (d.kind) {
    case "symbol":
      return [t.symbol];
    case "side":
      return [t.direction === "long" ? "Long" : "Short"];
    case "model":
      return [t.discretionary ? "Discretionary" : modelName(t.model)];
    case "session":
      return [t.session ?? NONE];
    case "window":
      return [t.window ?? NONE];
    case "weekday":
      return [WEEKDAYS[t.opened.weekday]!];
    case "hour":
      return [`${String(t.opened.hour).padStart(2, "0")}:00`];
    case "result": {
      const r = tradeResult(t.r, t.breakevenR ?? breakevenR);
      return [r === null ? "No R" : r === "win" ? "Win" : r === "loss" ? "Loss" : "Breakeven"];
    }
    case "tag": {
      const v = tagsIn(t, d.category);
      return v.length ? v : [NONE];
    }
  }
}

function cellOf(trades: readonly AnalyticsTrade[], metric: PivotMetric, breakevenR: number): PivotCell {
  if (!trades.length) return { trades: 0, value: null };
  const s = reportStats(trades, breakevenR);
  const value = metric === "trades" ? trades.length : metric === "netR" ? (s.withR ? s.net.r : null) : metric === "winRate" ? s.winRatePct : metric === "expectancy" ? s.expectancyR : s.profitFactor;
  return { trades: trades.length, value };
}

/** Order: weekdays and hours in time order, everything else by trade count (most first), "None" last. */
function order(d: PivotDimension, counts: Map<string, number>): string[] {
  const keys = [...counts.keys()];
  if (d.kind === "weekday") return WEEKDAYS.filter((w) => counts.has(w));
  if (d.kind === "hour") return keys.sort();
  if (d.kind === "result") return ["Win", "Breakeven", "Loss", "No R"].filter((k) => counts.has(k));
  return keys.sort((a, b) => Number(a === NONE) - Number(b === NONE) || counts.get(b)! - counts.get(a)! || a.localeCompare(b));
}

export function pivot(
  trades: readonly AnalyticsTrade[],
  rows: PivotDimension,
  cols: PivotDimension,
  metric: PivotMetric,
  opts: { readonly modelName?: (id: string | null) => string; readonly breakevenR?: number } = {},
): PivotGrid {
  const band = opts.breakevenR ?? DEFAULT_BREAKEVEN_R;
  const name = opts.modelName ?? ((id) => id ?? "No model");
  const rowCounts = new Map<string, number>();
  const colCounts = new Map<string, number>();
  const placed = trades.map((t) => ({ t, r: valuesOf(t, rows, name, band), c: valuesOf(t, cols, name, band) }));
  for (const p of placed) {
    for (const r of p.r) rowCounts.set(r, (rowCounts.get(r) ?? 0) + 1);
    for (const c of p.c) colCounts.set(c, (colCounts.get(c) ?? 0) + 1);
  }
  const rowKeys = order(rows, rowCounts);
  const colKeys = order(cols, colCounts);
  const where = (r: string | null, c: string | null) => placed.filter((p) => (r === null || p.r.includes(r)) && (c === null || p.c.includes(c))).map((p) => p.t);
  return {
    rows: rowKeys,
    cols: colKeys,
    cells: rowKeys.map((r) => colKeys.map((c) => cellOf(where(r, c), metric, band))),
    rowTotals: rowKeys.map((r) => cellOf(where(r, null), metric, band)),
    colTotals: colKeys.map((c) => cellOf(where(null, c), metric, band)),
    total: cellOf(trades, metric, band),
  };
}
