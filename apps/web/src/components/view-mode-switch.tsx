"use client";

import { createContext, useContext, useEffect } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CURRENCY_SYMBOL, type Currency } from "@/lib/accounts/model";
import { mixedReason } from "@/lib/accounts/selection";
import { mixedStepsReason, stepsWord, type PageSteps } from "@/lib/steps";
import { useViewMode, type ViewMode, shownMode } from "@/lib/view-mode";
import { SegmentedControl, type SegmentOption } from "./segmented-control";

export { DEFAULT_VIEW_MODE, VIEW_MODES, type ViewMode } from "@/lib/view-mode";

const OPTIONS: readonly SegmentOption<ViewMode>[] = [
  { value: "currency", label: "$", ariaLabel: "Account currency" },
  { value: "percent", label: "%", ariaLabel: "Percent of starting balance" },
  { value: "r", label: "R", ariaLabel: "R multiple" },
  { value: "pips", label: "pips", ariaLabel: "Gross pips" },
];

export interface ViewModeSwitchProps {
  readonly value?: ViewMode;
  readonly onValueChange?: (mode: ViewMode) => void;
  /** The selected accounts' currency. "mixed" turns the money view off (Q13, Q93). */
  readonly currency?: Currency | "mixed" | null;
  /** The selected accounts' currencies, to name them when they differ. */
  readonly currencies?: readonly Currency[];
  /** Optional lab-only reason money view is unavailable for a single-currency selection (e.g. non-USD account on USD fixtures). */
  readonly moneyDisabledReason?: string | null;
  /** Fall back to R when selected accounts have no common starting balance. */
  readonly percentOff?: boolean;
  /** The page's price steps (V1.2 P2-a): one names the pips option ("ticks"); a mix turns it off. Pips when unset. */
  readonly steps?: PageSteps;
}

/**
 * Standalone privacy toggle (Decision C8 / P1-11): hides money and size on screens that do not
 * have multi-unit figures (Settings, Progress, Today Close).
 */
export function PrivacyToggle({ value, onValueChange }: { readonly value?: ViewMode; readonly onValueChange?: (mode: ViewMode) => void }) {
  const stored = useViewMode((s) => s.mode);
  const togglePrivacy = useViewMode((s) => s.togglePrivacy);
  const privacy = (value ?? stored) === "privacy";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-pressed={privacy}
            aria-label="Privacy: hide money and size"
            onClick={() => {
              if (value === undefined) togglePrivacy();
              onValueChange?.(privacy ? useViewMode.getState().lastUnit : "privacy");
            }}
          />
        }
      >
        {privacy ? <EyeOff aria-hidden strokeWidth={1.5} /> : <Eye aria-hidden strokeWidth={1.5} />}
      </TooltipTrigger>
      <TooltipContent>{privacy ? "Privacy on: money and size hidden" : "Hide money and size"}</TooltipContent>
    </Tooltip>
  );
}

/**
 * Sits beside Filters, Date range and the account selector in the page header. Uncontrolled, it
 * drives the shared view-mode store, so every number on the page follows it.
 */
export function ViewModeSwitch({ value, onValueChange, currency, currencies = [], moneyDisabledReason, percentOff = false, steps }: ViewModeSwitchProps) {
  const stored = useViewMode((s) => s.mode);
  const setMode = useViewMode((s) => s.setMode);
  const report = useContext(ViewLabelContext);
  const mixed = currency === "mixed";
  const moneyOff = mixed || Boolean(moneyDisabledReason);
  const pipsOff = steps?.step === null;
  const mode = value ?? shownMode(stored, moneyOff, pipsOff, percentOff);
  const percentReason = mixed ? mixedReason(currencies) : (moneyDisabledReason ?? "money view is off");
  // Money can't be added across currencies: the page shows R instead, and the stored choice is kept
  // for when a single currency is selected again.
  const options = OPTIONS.map((o) =>
    o.value === "pips"
      ? pipsOff
        ? {
            ...o,
            ariaLabel: `Gross pips, ticks or points (off: ${mixedStepsReason(steps!)})`,
            disabled: true,
            reason: `Pips view is off: ${mixedStepsReason(steps!)}. R still works.`,
          }
        : steps?.step && steps.step !== "pip"
          ? { ...o, label: stepsWord(steps.step), ariaLabel: `Gross ${stepsWord(steps.step)}` }
          : o
      : o.value === "percent"
        ? percentOff
          ? {
              ...o,
              ariaLabel: `Percent of starting balance (off: ${percentReason})`,
              disabled: true,
              reason: `Percent view is off: ${percentReason}. R${pipsOff ? "" : " and pips"} still work${pipsOff ? "s" : ""}.`,
            }
          : o
      : o.value !== "currency"
      ? o
      : mixed
        ? {
            ...o,
            label: currencies.length ? currencies.map((c) => CURRENCY_SYMBOL[c]).join("/") : "¤",
            ariaLabel: `Account currency (off: ${mixedReason(currencies)})`,
            disabled: true,
            reason: `Money view is off: ${mixedReason(currencies)}. R${pipsOff ? "" : " and pips"} still work${pipsOff ? "s" : ""}.`,
          }
        : moneyDisabledReason
          ? {
              ...o,
              label: currency ? CURRENCY_SYMBOL[currency] : "$",
              ariaLabel: `Account currency (off: ${moneyDisabledReason})`,
              disabled: true,
              reason: `Money view is off: ${moneyDisabledReason}. R${pipsOff ? "" : " and pips"} still work${pipsOff ? "s" : ""}.`,
            }
        : currency
          ? { ...o, label: CURRENCY_SYMBOL[currency], ariaLabel: `Account currency (${currency})` }
          : o,
  );

  // Report the actual selected option, including real currency and instrument step labels.
  const label = mode === "privacy" ? "Privacy" : options.find((option) => option.value === mode)?.label;
  useEffect(() => {
    if (!report || typeof label !== "string") return;
    report(label);
    return () => report(null);
  }, [label, report]);

  // Privacy isn't a unit: it hides money and size, and figures show in R meanwhile (Q49). It is its own
  // toggle beside the units (Ikram, 8 Dec 2026); choosing a unit turns it off.
  const privacy = mode === "privacy";
  return (
    <span data-tap-group className="inline-flex items-center">
      <SegmentedControl
        label="View mode"
        options={options}
        value={privacy ? "r" : mode}
        onValueChange={(next) => {
          if (value === undefined) setMode(next);
          onValueChange?.(next);
        }}
      />
      <span aria-hidden className="toolbar-divider" />
      <PrivacyToggle value={value} onValueChange={onValueChange} />
    </span>
  );
}

export const ViewLabelContext = createContext<((label: string | null) => void) | null>(null);
