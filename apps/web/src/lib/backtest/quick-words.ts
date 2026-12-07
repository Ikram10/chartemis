import { instrumentWords, PIP_VALUE_DEFAULT_CURRENCY, type Instrument, type SizingKind } from "@chartemis/core";

/**
 * The workbench row's words (V1.2 P0-2 to P0-4): the size in the instrument's own unit, how it was
 * sized, and why a pair can't be sized (its value currency has no rate into the account's).
 */

type Spec = Pick<Instrument, "label" | "pipValue" | "unit" | "stepName" | "sizeStep" | "minSize" | "costs">;

export function sizingKindText(kind: SizingKind, i: Spec, size: number, symbol = ""): string {
  const w = instrumentWords(i);
  switch (kind) {
    case "risk":
      return "sized on the account's balance";
    case "notional":
      return `sized on a notional ${symbol}10,000 (no balance)`;
    case "fixed":
      return `${w.size(size)} a trade (no risk % set)`;
    case "minimum":
      return `${w.size(size)}, the smallest size`;
  }
}

/** Why a pair can't be sized: its value currency differs from the account's and the session has no rate. */
export function noRateText(i: Spec, accountCurrency: string): string {
  const from = (i.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY).toUpperCase();
  return `${i.label} is valued in ${from} and this account is in ${accountCurrency}. Its trades need a ${from} rate on the session to be sized and costed.`;
}

/** Why the instrument's own costs can't be applied on Add trade: they are in another currency, with no rate. */
export function noCostRateText(i: Spec, accountCurrency: string, inSession: boolean): string {
  const from = (i.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY).toUpperCase();
  return `${i.label} costs are in ${from} and this account is in ${accountCurrency}: ${inSession ? `add a ${from} rate under Edit session, or type them by hand` : "type them by hand"}.`;
}
