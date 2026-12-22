"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ReportsFigures } from "@/lib/reports/figures";

/**
 * What the Reports tabs read (Phase 5C): the figures the server built from the trades the page shows
 * (the fixture month in the lab, the URL's selection in the app), the base for % (null with mixed
 * currencies, Q93) and where links go. Plain data, so a server page can hand it over.
 */
export interface ReportsValue {
  readonly figures: ReportsFigures;
  /** The base for % (Q30); null with mixed currencies, so money and % read in R. */
  readonly startBalance: number | null;
  /** The balances behind the drawdown couldn't be read, so a missing drawdown says that, not "needs one currency". */
  readonly balanceUnread?: boolean;
  /** "Nov 2026", "All time", "2–13 Nov 2026". */
  readonly periodLabel: string;
  /** A trade's page: this prefix plus its id. */
  readonly tradeHrefBase: string;
  /** A day in the Trades Day view: this prefix plus the day key (`2026-11-05`), or its day of month in the lab. */
  readonly dayHrefBase: string;
  readonly dayAnchor?: "key" | "dayOfMonth";
  /** Shows the Export PDF button, disabled until 5F (the lab only: the live app hides what isn't built, 3R-iv). */
  readonly exportSoon?: boolean;
}

/** A day's link in the Trades Day view. */
export const dayHref = (v: Pick<ReportsValue, "dayHrefBase" | "dayAnchor">, key: string) => `${v.dayHrefBase}${v.dayAnchor === "dayOfMonth" ? Number(key.slice(8, 10)) : key}`;

const ReportsContext = createContext<ReportsValue | null>(null);

export function ReportsProvider({ value, children }: { value: ReportsValue; children: ReactNode }) {
  return <ReportsContext.Provider value={value}>{children}</ReportsContext.Provider>;
}

export function useReports(): ReportsValue {
  const v = useContext(ReportsContext);
  if (!v) throw new Error("useReports needs a ReportsProvider");
  return v;
}

/** The base for %, when a provider is above (the lab's Compare, Calendar and Recaps have none until 5D). */
export function useReportsBase(): { readonly present: boolean; readonly startBalance: number | null } {
  const v = useContext(ReportsContext);
  return v ? { present: true, startBalance: v.startBalance } : { present: false, startBalance: null };
}

const ROnlyContext = createContext(false);

/**
 * Amounts inside read in R only, whatever the view mode (privacy kept): a backtest balance is
 * notional, so a backtest page never shows money, % or pips (Phase 6C Stats tab).
 */
export function ROnly({ children }: { children: ReactNode }) {
  return <ROnlyContext.Provider value>{children}</ROnlyContext.Provider>;
}

export const useROnly = () => useContext(ROnlyContext);
