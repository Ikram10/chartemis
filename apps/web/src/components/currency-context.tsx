"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Currency } from "@/lib/accounts/model";

/**
 * The account currency the page's money figures are in (P0-3): set by Dashboard and Reports from
 * the selected accounts. Defaults to USD when no provider is mounted (lab pages, isolated tests).
 */
const CurrencyContext = createContext<Currency | "mixed" | null>("USD");

export function CurrencyProvider({ value, children }: { value: Currency | "mixed" | null; children: ReactNode }) {
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export const usePageCurrency = () => useContext(CurrencyContext);
