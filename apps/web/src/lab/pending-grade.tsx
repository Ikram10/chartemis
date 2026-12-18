"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { PendingGradeProvider } from "@/components/shell/pending-grade";

function ResolvedPendingGrade({
  defaultCount,
  practiceCount,
  children,
}: {
  defaultCount: number;
  practiceCount: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const queue = useSearchParams().get("queue");
  const count =
    pathname.startsWith("/lab/empty") || pathname === "/lab/grade/done"
      ? 0
      : queue === "practice"
        ? practiceCount
        : defaultCount;
  return <PendingGradeProvider count={count}>{children}</PendingGradeProvider>;
}

/** Fixture-derived pending Grade count for the design lab (zero on empty/done, default queue, or practice queue). */
export function LabPendingGradeProvider({
  defaultCount,
  practiceCount,
  children,
}: {
  defaultCount: number;
  practiceCount: number;
  children: ReactNode;
}) {
  return (
    <Suspense fallback={<PendingGradeProvider count={defaultCount}>{children}</PendingGradeProvider>}>
      <ResolvedPendingGrade defaultCount={defaultCount} practiceCount={practiceCount}>
        {children}
      </ResolvedPendingGrade>
    </Suspense>
  );
}
