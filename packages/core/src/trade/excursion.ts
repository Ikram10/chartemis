/**
 * MAE / MFE sanity check.
 *
 * design-direction.md §3: "for a long, MFE ≥ exit and MAE ≤ entry (reverse for shorts).
 * On failure show a data-quality flag, not a number."
 */

import type { Direction } from "./stop";

export type ExcursionIssue =
  /** The best price reached is worse than the exit price, which is impossible. */
  | "mfe-worse-than-exit"
  /** The worst price reached is better than the entry price, which is impossible. */
  | "mae-better-than-entry";

export interface ExcursionInput {
  readonly direction: Direction;
  readonly entry: number;
  readonly exit: number;
  /** Maximum adverse excursion, as a price. */
  readonly mae: number;
  /** Maximum favourable excursion, as a price. */
  readonly mfe: number;
}

export type ExcursionCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly flag: "data-quality"; readonly issues: readonly ExcursionIssue[] };

const SAME_PRICE = 1e-9;

export function checkExcursion({ direction, entry, exit, mae, mfe }: ExcursionInput): ExcursionCheck {
  for (const [name, value] of Object.entries({ entry, exit, mae, mfe })) {
    if (!Number.isFinite(value)) throw new RangeError(`${name} must be a finite price`);
  }
  const sign = direction === "long" ? 1 : -1;
  const issues: ExcursionIssue[] = [];
  if ((mfe - exit) * sign < -SAME_PRICE) issues.push("mfe-worse-than-exit");
  if ((entry - mae) * sign < -SAME_PRICE) issues.push("mae-better-than-entry");
  return issues.length === 0 ? { ok: true } : { ok: false, flag: "data-quality", issues };
}
