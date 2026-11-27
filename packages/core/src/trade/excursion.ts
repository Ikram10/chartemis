/**
 * MAE / MFE sanity check.
 *
 * design-direction.md §3: "for a long, MFE ≥ exit and MAE ≤ entry (reverse for shorts).
 * On failure show a data-quality flag, not a number." Widened by Ikram (26 Nov 2026, Q6): price
 * traded at both entry and exit, so for a long MFE ≥ max(entry, exit) and MAE ≤ min(entry, exit)
 * (reverse for shorts). This also catches a losing long whose MFE is below its entry.
 */

import type { Direction } from "./stop";

export type ExcursionIssue =
  /** The best price reached is worse than the exit price, which is impossible. */
  | "mfe-worse-than-exit"
  /** The worst price reached is better than the entry price, which is impossible. */
  | "mae-better-than-entry"
  /** The best price reached is worse than the entry price, which is impossible (Q6). */
  | "mfe-worse-than-entry"
  /** The worst price reached is better than the exit price, which is impossible (Q6). */
  | "mae-better-than-exit";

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
  if ((mfe - entry) * sign < -SAME_PRICE) issues.push("mfe-worse-than-entry");
  if ((exit - mae) * sign < -SAME_PRICE) issues.push("mae-better-than-exit");
  return issues.length === 0 ? { ok: true } : { ok: false, flag: "data-quality", issues };
}

export interface ExcursionFillsInput {
  readonly direction: Direction;
  /** Every opening fill's price (one for a single entry). */
  readonly entries: readonly number[];
  /** Every closing fill's price: price traded at each of them. */
  readonly exits: readonly number[];
  readonly mae: number;
  readonly mfe: number;
}

/**
 * Q6 checked against every fill (Q129, recommended 27 Nov 2026, to confirm): price traded at each
 * entry and each exit, so for a long MFE ≥ the highest fill and MAE ≤ the lowest fill (reverse for
 * shorts). With one entry and one exit it is exactly `checkExcursion`.
 */
export function checkExcursionFills({ direction, entries, exits, mae, mfe }: ExcursionFillsInput): ExcursionCheck {
  if (!entries.length || !exits.length) throw new RangeError("a trade needs at least one entry and one exit fill");
  for (const [name, value] of Object.entries({ mae, mfe })) {
    if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be a positive price`);
  }
  for (const p of [...entries, ...exits]) if (!Number.isFinite(p) || p <= 0) throw new RangeError("fill prices must be positive");
  const best = direction === "long" ? Math.max : Math.min;
  const worst = direction === "long" ? Math.min : Math.max;
  const sign = direction === "long" ? 1 : -1;
  const issues: ExcursionIssue[] = [];
  if ((mfe - best(...exits)) * sign < -SAME_PRICE) issues.push("mfe-worse-than-exit");
  if ((worst(...entries) - mae) * sign < -SAME_PRICE) issues.push("mae-better-than-entry");
  if ((mfe - best(...entries)) * sign < -SAME_PRICE) issues.push("mfe-worse-than-entry");
  if ((worst(...exits) - mae) * sign < -SAME_PRICE) issues.push("mae-better-than-exit");
  return issues.length === 0 ? { ok: true } : { ok: false, flag: "data-quality", issues };
}
