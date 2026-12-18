"use client";

import { createContext, useContext, type ReactNode } from "react";

const PendingGradeContext = createContext<number | null>(null);

export function PendingGradeProvider({ count, children }: { count: number | null; children: ReactNode }) {
  return <PendingGradeContext.Provider value={count}>{children}</PendingGradeContext.Provider>;
}

export function usePendingGradeCount(): number | null {
  return useContext(PendingGradeContext);
}

/** Compact badge text for pending trades to grade: hidden at 0, exact 1–99, "99+" above 99. */
export function formatPendingGradeBadge(count: number | null): string | null {
  if (count === null || count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}

/** Accessible label for the Grade navigation link when a pending count is present. */
export function pendingGradeLabel(count: number | null): string {
  if (count === null || count <= 0) return "Grade";
  return `Grade ${count} pending`;
}

/** Tooltip text for the Grade item in the collapsed rail. */
export function pendingGradeTooltip(count: number | null): string {
  if (count === null || count <= 0) return "Grade";
  return `Grade · ${count} pending`;
}
