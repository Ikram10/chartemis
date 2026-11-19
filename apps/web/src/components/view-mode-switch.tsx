"use client";

import { EyeOff } from "lucide-react";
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
}

/**
 * Sits beside Filters, Date range and the account selector in the page header. Uncontrolled, it
 * drives the shared view-mode store, so every number on the page follows it.
 */
export function ViewModeSwitch({ value, onValueChange }: ViewModeSwitchProps) {
  const stored = useViewMode((s) => s.mode);
  const setMode = useViewMode((s) => s.setMode);
  const mode = value ?? stored;

  return (
    <SegmentedControl
      label="View mode"
      options={OPTIONS}
      value={mode}
      onValueChange={(next) => {
        if (value === undefined) setMode(next);
        onValueChange?.(next);
      }}
    />
  );
}
