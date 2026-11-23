"use client";

import { EyeOff } from "lucide-react";
import { useState } from "react";
import { SegmentedControl, type SegmentOption } from "./segmented-control";

/** master-plan §1: view modes are $, %, R, pips and privacy; R is the default. */
export const VIEW_MODES = ["currency", "percent", "r", "pips", "privacy"] as const;
export type ViewMode = (typeof VIEW_MODES)[number];
export const DEFAULT_VIEW_MODE: ViewMode = "r";

const OPTIONS: readonly SegmentOption<ViewMode>[] = [
  { value: "currency", label: "$", ariaLabel: "Account currency" },
  { value: "percent", label: "%", ariaLabel: "Percent" },
  { value: "r", label: "R", ariaLabel: "R multiple" },
  { value: "pips", label: "pips" },
  { value: "privacy", label: <EyeOff aria-hidden strokeWidth={1.5} />, ariaLabel: "Privacy: hide amounts" },
];

export interface ViewModeSwitchProps {
  readonly value?: ViewMode;
  readonly onValueChange?: (mode: ViewMode) => void;
}

/** Sits beside Filters, Date range and the account selector in the page header. */
export function ViewModeSwitch({ value, onValueChange }: ViewModeSwitchProps) {
  const [internal, setInternal] = useState<ViewMode>(DEFAULT_VIEW_MODE);
  const mode = value ?? internal;

  return (
    <SegmentedControl
      label="View mode"
      options={OPTIONS}
      value={mode}
      onValueChange={(next) => {
        setInternal(next);
        onValueChange?.(next);
      }}
    />
  );
}
