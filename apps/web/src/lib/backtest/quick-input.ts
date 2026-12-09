/**
 * The workbench's row as it reaches the server (Phase 6B-ii): rebuilt field by field from unknown
 * input, so nothing the browser sends is trusted. Times are wall times in the session's chart zone,
 * else yours ("YYYY-MM-DDTHH:MM", the replayed market times); prices are positive numbers. Partial
 * exits (V1.2 P1) are at most 5, each a % above 0 and below 100, a price and a wall time; the exit
 * reason is one of core `EXIT_REASONS`, or none.
 */
import { EXIT_REASONS, MAX_PARTIALS, type ExitReason, type QuickEntryRow, type QuickPartial } from "@chartemis/core";

export interface QuickTradeInput {
  /** The instrument's symbol, one of yours. */
  readonly symbol: string;
  readonly row: QuickEntryRow;
  /** The chart zone the row was typed in (0032), null = yours; absent from an older tab (unknown). */
  readonly chartZone?: string | null;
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
  const partials = partialsOf(o.partials);
  if (!partials) return null;
  const exitReason = exitReasonOf(o.exitReason);
  if (exitReason === undefined) return null;
  const excursion = excursionOf(o.excursion);
  if (excursion === undefined) return null;
  const zone = o.chartZone;
  if (zone !== undefined && zone !== null && (typeof zone !== "string" || zone.length > 64)) return null;
  return { symbol, row: { openTime, closeTime, direction, entry, stop, target, exit, partials, exitReason, ...(excursion ? { excursion } : {}) }, ...(zone === undefined ? {} : { chartZone: zone }) };
}

/** Absent = none (an older tab). Any line that doesn't read makes the whole row unreadable. */
function partialsOf(v: unknown): QuickPartial[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > MAX_PARTIALS) return null;
  const out: QuickPartial[] = [];
  for (const x of v) {
    if (!x || typeof x !== "object" || Array.isArray(x)) return null;
    const { pct, price, time } = x as Record<string, unknown>;
    if (typeof pct !== "number" || !Number.isFinite(pct) || pct <= 0 || pct >= 100) return null;
    const p = priceOf(price);
    if (typeof p !== "number" || typeof time !== "string" || !WALL.test(time)) return null;
    out.push({ pct, price: p, time });
  }
  return out;
}

/** null or absent = none; one of the four; anything else undefined (unreadable). */
function exitReasonOf(v: unknown): ExitReason | null | undefined {
  if (v === undefined || v === null) return null;
  return typeof v === "string" && (EXIT_REASONS as readonly string[]).includes(v) ? (v as ExitReason) : undefined;
}

/** Absent or null = none; both prices, or the whole row is unreadable. */
function excursionOf(v: unknown): { mae: number; mfe: number } | null | undefined {
  if (v === undefined || v === null) return null;
  if (typeof v !== "object" || Array.isArray(v)) return undefined;
  const mae = priceOf((v as Record<string, unknown>).mae);
  const mfe = priceOf((v as Record<string, unknown>).mfe);
  return typeof mae === "number" && typeof mfe === "number" ? { mae, mfe } : undefined;
}
