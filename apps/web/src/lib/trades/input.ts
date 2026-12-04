/**
 * Add trade's form, rebuilt field by field from what the browser sent (unknown input). Anything that
 * isn't the right shape gives null, and the action refuses it; numbers must be finite, text short
 * and on one line. The figures are worked out again on the server from this form, never taken from
 * the browser.
 */
import { LINE_BREAK } from "@chartemis/core";
import type { TradeForm } from "@/components/entry/entry-context";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
/** A finite number or null; anything else is unreadable (undefined). */
const numOrNull = (v: unknown): number | null | undefined => (v === null ? null : typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e12 ? v : undefined);
const text = (v: unknown, max: number): string | undefined => (typeof v === "string" && v.length <= max && !LINE_BREAK.test(v) ? v : undefined);
const side = (v: unknown): "Buy" | "Sell" | undefined => (v === "Buy" || v === "Sell" ? v : undefined);
const uuidOrNull = (v: unknown): string | null | undefined => (v === null ? null : isUuid(v) ? v : undefined);

/** At most this many fills on one typed trade (save_trade's cap). */
export const MAX_FILLS = 50;

export function parseTradeForm(input: unknown): TradeForm | null {
  const f = obj(input);
  if (!f) return null;
  const planned = obj(f.planned);
  if (!Array.isArray(f.fills) || f.fills.length > MAX_FILLS || !planned) return null;
  const fills: TradeForm["fills"][number][] = [];
  for (const raw of f.fills) {
    const x = obj(raw);
    const time = text(x?.time, 40);
    const s = side(x?.side);
    const price = numOrNull(x?.price);
    const lots = numOrNull(x?.lots);
    const commission = numOrNull(x?.commission);
    const fee = numOrNull(x?.fee);
    // Swap is signed (Q122); a fill without it has none.
    const swap = x?.swap === undefined ? 0 : numOrNull(x.swap);
    if (!x || time === undefined || !s || price === undefined || lots === undefined || commission == null || fee == null || swap == null) return null;
    fills.push({ time, side: s, price, lots, commission, fee, swap });
  }
  const accountId = uuidOrNull(f.accountId ?? null);
  const backtestSessionId = uuidOrNull(f.backtestSessionId ?? null);
  const pair = uuidOrNull(f.pair);
  const model = uuidOrNull(f.model);
  const stop = numOrNull(f.stop);
  const target = numOrNull(f.target);
  const setup = f.setup === null ? null : text(f.setup, 80);
  const pTime = text(planned.time, 40);
  const pSide = side(planned.side);
  const pEntry = numOrNull(planned.entry);
  if (
    accountId === undefined || backtestSessionId === undefined || pair === undefined || model === undefined || stop === undefined || target === undefined || setup === undefined ||
    typeof f.noStop !== "boolean" || typeof f.missed !== "boolean" || (f.discretionary !== undefined && typeof f.discretionary !== "boolean") ||
    pTime === undefined || !pSide || pEntry === undefined
  ) {
    return null;
  }
  return {
    accountId,
    pair,
    model,
    discretionary: f.discretionary === true,
    backtestSessionId,
    fills,
    stop,
    target,
    setup,
    noStop: f.noStop,
    missed: f.missed,
    planned: { time: pTime, side: pSide, entry: pEntry },
  };
}
