"use client";

import { createContext, useContext, type ReactNode } from "react";
import { mixedUnitsReason, PIP_STEPS, type PageSteps } from "@/lib/steps";

/**
 * The price step the page's figures are in (V1.2 P2-a): set by the Dashboard and Reports from their
 * trades. Pips everywhere else, so a page without a provider is unchanged.
 */
const StepsContext = createContext<PageSteps>(PIP_STEPS);

export function StepsProvider({ value, children }: { value: PageSteps; children: ReactNode }) {
  return <StepsContext.Provider value={value}>{children}</StepsContext.Provider>;
}

export const usePageSteps = () => useContext(StepsContext);

/**
 * The page's size words (V1.2 P2-a): its unit ("contracts") and a size format (lots to two decimals,
 * whole contracts and shares as whole numbers); `unit` null when its trades mix units.
 */
export function usePageSize() {
  const s = usePageSteps();
  const unit = s.sizeUnit === undefined ? "lot" : s.sizeUnit;
  return {
    unit,
    units: `${unit ?? "lot"}s`,
    format: (n: number) => (unit === "lot" || unit === null || !Number.isInteger(n) ? n.toFixed(2) : String(n)),
    reason: unit === null ? mixedUnitsReason(s) : null,
  };
}
