"use client";

import { createContext, useContext, type ReactNode } from "react";
import { PIP_STEPS, type PageSteps } from "@/lib/steps";

/**
 * The price step the page's figures are in (V1.2 P2-a): set by the Dashboard and Reports from their
 * trades. Pips everywhere else, so a page without a provider is unchanged.
 */
const StepsContext = createContext<PageSteps>(PIP_STEPS);

export function StepsProvider({ value, children }: { value: PageSteps; children: ReactNode }) {
  return <StepsContext.Provider value={value}>{children}</StepsContext.Provider>;
}

export const usePageSteps = () => useContext(StepsContext);
