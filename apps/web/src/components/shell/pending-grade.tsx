"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const PendingGradeContext = createContext<number | null>(null);

export function PendingGradeProvider({ count, children }: { count: number | null; children: ReactNode }) {
  return <PendingGradeContext.Provider value={count}>{children}</PendingGradeContext.Provider>;
}

/** Keep the shell interactive while the optional count streams in. */
export function LiveGradeProvider({ pending, children }: { pending: Promise<number | null>; children: ReactNode }) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    void pending.then(
      (value) => { if (current) setCount(value); },
      () => { if (current) setCount(null); },
    );
    return () => { current = false; };
  }, [pending]);
  return <PendingGradeProvider count={count}>{children}</PendingGradeProvider>;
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
