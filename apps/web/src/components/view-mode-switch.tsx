"use client";

import { EyeOff } from "lucide-react";
import { CURRENCY_SYMBOL, type Currency } from "@/lib/accounts/model";
import { mixedReason } from "@/lib/accounts/selection";
import { useViewMode, type ViewMode } from "@/lib/view-mode";
import { SegmentedControl, type SegmentOption } from "./segmented-control";

export { DEFAULT_VIEW_MODE, VIEW_MODES, type ViewMode } from "@/lib/view-mode";

const OPTIONS: readonly SegmentOption<ViewMode>[] = [
  { value: "currency", label: "$", ariaLabel: "Account currency" },
  { value: "percent", label: "%", ariaLabel: "Percent of starting balance" },
  { value: "r", label: "R", ariaLabel: "R multiple" },
  { value: "pips", label: "pips", ariaLabel: "Gross pips" },
  { value: "privacy", label: <EyeOff aria-hidden strokeWidth={1.5} />, ariaLabel: "Privacy: hide money and size" },
];

export interface ViewModeSwitchProps {
  readonly value?: ViewMode;
  readonly onValueChange?: (mode: ViewMode) => void;
  /** The selected accounts' currency. "mixed" turns the money view off (Q13, Q93). */
  readonly currency?: Currency | "mixed" | null;
  /** The selected accounts' currencies, to name them when they differ. */
  readonly currencies?: readonly Currency[];
}

/**
 * Sits beside Filters, Date range and the account selector in the page header. Uncontrolled, it
 * drives the shared view-mode store, so every number on the page follows it.
 */
export function ViewModeSwitch({ value, onValueChange, currency, currencies = [] }: ViewModeSwitchProps) {
  const stored = useViewMode((s) => s.mode);
  const setMode = useViewMode((s) => s.setMode);
  const mixed = currency === "mixed";
  const mode = value ?? (mixed && stored === "currency" ? "r" : stored);
  // Money can't be added across currencies: the page shows R instead, and the stored choice is kept
  // for when a single currency is selected again.
  const options = OPTIONS.map((o) =>
    o.value !== "currency"
      ? o
      : mixed
        ? {
            ...o,
            label: currencies.length ? currencies.map((c) => CURRENCY_SYMBOL[c]).join("/") : "¤",
            ariaLabel: `Account currency (off: ${mixedReason(currencies)})`,
            disabled: true,
            reason: `Money view is off: ${mixedReason(currencies)}. R and pips still work.`,
          }
        : currency
          ? { ...o, label: CURRENCY_SYMBOL[currency], ariaLabel: `Account currency (${currency})` }
          : o,
  );

  return (
    <SegmentedControl
      label="View mode"
      options={options}
      value={mode}
      onValueChange={(next) => {
        if (value === undefined) setMode(next);
        onValueChange?.(next);
      }}
    />
  );
}
