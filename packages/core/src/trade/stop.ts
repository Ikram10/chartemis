/**
 * Stop validation.
 *
 * design-direction.md §3: "A stop must sit on the loss side of entry. Equal or wrong side is
 * rejected. R is never blank: no stop, no R, and the trade carries a visible No stop flag."
 */

export type Direction = "long" | "short";

export type StopRejection = "no-stop" | "stop-equals-entry" | "stop-on-profit-side";

export type StopCheck =
  | { readonly ok: true; /** Entry-to-stop distance in price terms, always positive. */ readonly distance: number }
  | { readonly ok: false; readonly reason: StopRejection };

/** Prices closer than this are the same price (far below one pipette on any pair we trade). */
const SAME_PRICE = 1e-9;

export function validateStop(direction: Direction, entry: number, stop: number | null | undefined): StopCheck {
  if (stop === null || stop === undefined || !Number.isFinite(stop)) return { ok: false, reason: "no-stop" };
  if (!Number.isFinite(entry)) throw new RangeError("entry must be a finite price");

  const distance = direction === "long" ? entry - stop : stop - entry;
  if (Math.abs(distance) < SAME_PRICE) return { ok: false, reason: "stop-equals-entry" };
  if (distance < 0) return { ok: false, reason: "stop-on-profit-side" };
  return { ok: true, distance };
}
