/**
 * The workbench's row as it reaches the server (Phase 6B-ii): rebuilt field by field from unknown
 * input, so nothing the browser sends is trusted. Times are wall times in your zone
 * ("YYYY-MM-DDTHH:MM", the replayed market times); prices are positive numbers.
 */
import type { QuickEntryRow } from "@chartemis/core";

export interface QuickTradeInput {
  /** The instrument's symbol, one of yours. */
  readonly symbol: string;
  readonly row: QuickEntryRow;
}

const WALL = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d$/;
const MAX_PRICE = 10_000_000;

const priceOf = (v: unknown): number | null | undefined => {
  if (v === null) return null;
  return typeof v === "number" && Number.isFinite(v) && v > 0 && v < MAX_PRICE ? v : undefined;
};

export function parseQuickRow(v: unknown): QuickTradeInput | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const { symbol, openTime, closeTime, direction } = o;
  if (typeof symbol !== "string" || !symbol.trim() || symbol.length > 32) return null;
  if (typeof openTime !== "string" || !WALL.test(openTime) || typeof closeTime !== "string" || !WALL.test(closeTime)) return null;
  if (direction !== "long" && direction !== "short") return null;
  const entry = priceOf(o.entry);
  const stop = priceOf(o.stop);
  const exit = priceOf(o.exit);
  const target = o.target === undefined ? null : priceOf(o.target);
  if (typeof entry !== "number" || typeof stop !== "number" || typeof exit !== "number" || target === undefined) return null;
  return { symbol, row: { openTime, closeTime, direction, entry, stop, target, exit } };
}
