/**
 * Fees, resets and payouts entered by hand (master-plan §1). A payout lowers the
 * balance and the peak, a reset restarts the balance at its base, a fee changes neither (Q81, Q86, Q124). Q95: a total for each kind, plus
 * "Net from the firm" = payouts − fees − resets.
 */

import { isCleanText, type FormIssue } from "./model";

export const PROP_KINDS = [
  { value: "fee", label: "Fee" },
  { value: "reset", label: "Reset" },
  { value: "payout", label: "Payout" },
] as const;
export type PropKind = (typeof PROP_KINDS)[number]["value"];

export interface PropTransaction {
  readonly id: string;
  readonly kind: PropKind;
  readonly amount: number;
  /** "YYYY-MM-DD". */
  readonly occurredOn: string;
  readonly note: string;
}

export interface PropTotals {
  readonly fee: number;
  readonly reset: number;
  readonly payout: number;
  /** Payouts − fees − resets. */
  readonly net: number;
}

const MAX_MONEY = 999_999_999_999.99;

const isRealDate = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso < "0001-01-01") return false;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
};

export function validatePropTransaction(t: Omit<PropTransaction, "id">): FormIssue[] {
  const issues: FormIssue[] = [];
  if (!PROP_KINDS.some((k) => k.value === t.kind)) issues.push({ field: "kind", level: "error", message: "Choose fee, reset or payout." });
  if (!(t.amount > 0)) issues.push({ field: "amount", level: "error", message: "Enter an amount above 0." });
  else if (t.amount > MAX_MONEY || Number(t.amount.toFixed(2)) !== t.amount) issues.push({ field: "amount", level: "error", message: "Enter an amount with at most 2 decimal places." });
  if (!isRealDate(t.occurredOn)) issues.push({ field: "date", level: "error", message: "Choose a date." });
  if (!isCleanText(t.note) || t.note.trim().length > 500) issues.push({ field: "note", level: "error", message: "A note can be at most 500 characters." });
  return issues;
}

/** Summed in whole cents, so the totals never drift. */
export function propTotals(list: readonly Pick<PropTransaction, "kind" | "amount">[]): PropTotals {
  const cents = { fee: 0, reset: 0, payout: 0 };
  for (const t of list) cents[t.kind] += Math.round(t.amount * 100);
  return { fee: cents.fee / 100, reset: cents.reset / 100, payout: cents.payout / 100, net: (cents.payout - cents.fee - cents.reset) / 100 };
}
