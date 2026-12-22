import { pairLabel } from "@/lib/format";
import type { TradeListRow } from "./mapping";

export type TradeSortColumn = "opened" | "pair" | "side" | "model" | "rating" | "net" | "r";
export type SortDirection = "asc" | "desc";

export interface TradeSort {
  readonly column: TradeSortColumn;
  readonly direction: SortDirection;
}

export const DEFAULT_SORT: TradeSort = { column: "opened", direction: "desc" };
export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];
export const DEFAULT_PAGE_SIZE: PageSize = 50;

/**
 * Pure quick-search filter for the live Trades table (P1-5): matches all space-separated tokens
 * case-insensitively against symbol (raw and formatted pair), model name, execution window and tags,
 * or against the trade's note (`inNotes`: the trades whose note holds each word, found on the server).
 */
export const searchWords = (query: string): string[] => query.trim().toLowerCase().split(/\s+/).filter(Boolean);

export function filterTradeRows(rows: readonly TradeListRow[], query: string, inNotes?: ReadonlyMap<string, ReadonlySet<string>>): TradeListRow[] {
  const tokens = searchWords(query);
  if (!tokens.length) return [...rows];
  return rows.filter((t) => {
    const hay = [
      t.symbol,
      pairLabel(t.symbol),
      t.direction === "long" ? "long" : "short",
      t.modelName ?? "",
      t.window ?? "",
      t.setupTag ?? "",
      ...(t.tagValues ?? []),
      t.noteText ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return tokens.every((tok) => hay.includes(tok) || inNotes?.get(tok)?.has(t.id) === true);
  });
}

/**
 * Numeric rank for the Rules kept column: within the rules (more rules kept first, A+ above a full
 * score) > Discretionary > Rule break (more kept first) > Not graded. It reads the saved verdict and
 * A+ only (non-negotiable 2: the screens never re-decide a stored verdict); A+ waits for usable
 * data (Q80).
 */
export function ratingRank(t: TradeListRow): number | null {
  if (t.tradeType !== "live") return null;
  if (t.rating) {
    const { verdict, aPlus, passed, total } = t.rating.stored;
    const ratio = total > 0 ? passed / total : 0;
    if (verdict === "rule-break") return 100 + Math.round(ratio * 100) / 100;
    if (verdict === "discretionary") return 200;
    return 300 + Math.round(ratio * 100) + (aPlus && !t.rating.dataFlag ? 10 : 0);
  }
  if (t.graded) return 200;
  return 0;
}

/** The numeric value of the Net column for sorting in the active display mode. */
export function netSortValue(
  t: TradeListRow,
  mode: "currency" | "percent" | "r" | "pips" | "privacy",
  startBalanceOf?: Readonly<Record<string, number>>,
): number | null {
  if (mode === "pips") return t.pips;
  if (mode === "percent") {
    const base = startBalanceOf?.[t.accountId];
    return t.net !== null && base && base > 0 ? (t.net / base) * 100 : null;
  }
  if (mode === "r" || mode === "privacy") return t.r;
  return t.net;
}

function compareNullable(a: number | null, b: number | null, dir: SortDirection): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return dir === "asc" ? a - b : b - a;
}

function compareText(a: string, b: string, dir: SortDirection): number {
  const cmp = a.localeCompare(b, undefined, { sensitivity: "base" });
  return dir === "asc" ? cmp : -cmp;
}

/** Stable sort over filtered trade rows; missing numeric values always sink to the bottom. */
export function sortTradeRows(
  rows: readonly TradeListRow[],
  sort: TradeSort,
  mode: "currency" | "percent" | "r" | "pips" | "privacy",
  startBalanceOf?: Readonly<Record<string, number>>,
): TradeListRow[] {
  const { column, direction } = sort;
  return [...rows].sort((a, b) => {
    let cmp = 0;
    switch (column) {
      case "opened":
        cmp = compareText(a.openedAt, b.openedAt, direction);
        break;
      case "pair":
        cmp = compareText(pairLabel(a.symbol), pairLabel(b.symbol), direction);
        break;
      case "side":
        cmp = compareText(a.direction, b.direction, direction);
        break;
      case "model":
        cmp = compareText(a.modelName ?? "\uffff", b.modelName ?? "\uffff", direction);
        break;
      case "rating":
        cmp = compareNullable(ratingRank(a), ratingRank(b), direction);
        break;
      case "net":
        cmp = compareNullable(netSortValue(a, mode, startBalanceOf), netSortValue(b, mode, startBalanceOf), direction);
        break;
      case "r":
        cmp = compareNullable(a.r, b.r, direction);
        break;
    }
    if (cmp !== 0) return cmp;
    // Deterministic tie-breaker: newest open first, then id.
    return b.openedAt.localeCompare(a.openedAt) || a.id.localeCompare(b.id);
  });
}

export function paginateRows<T>(rows: readonly T[], page: number, pageSize: number): {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageCount: number;
  readonly start: number;
  readonly end: number;
  readonly total: number;
} {
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const offset = (safePage - 1) * pageSize;
  const items = rows.slice(offset, offset + pageSize);
  return {
    items,
    page: safePage,
    pageCount,
    start: total === 0 ? 0 : offset + 1,
    end: offset + items.length,
    total,
  };
}
