"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { PendingGradeProvider } from "@/components/shell/pending-grade";

function PendingGradeSync({
  defaultCount,
  practiceCount,
  onCount,
}: {
  defaultCount: number;
  practiceCount: number;
  onCount: (count: number) => void;
}) {
  const pathname = usePathname();
  const queue = useSearchParams().get("queue");
  const count =
    pathname.startsWith("/lab/empty") || pathname === "/lab/grade/done"
      ? 0
      : queue === "practice"
        ? practiceCount
        : defaultCount;

  useEffect(() => {
    onCount(count);
  }, [count, onCount]);

  return null;
}

/**
 * Fixture-derived pending Grade count for the design lab (zero on empty/done, default queue, or
 * practice queue). Keeps `{children}` outside `<Suspense>` so SSR never duplicates `<main>`.
 */
export function LabPendingGradeProvider({
  defaultCount,
  practiceCount,
  children,
}: {
  defaultCount: number;
  practiceCount: number;
  children: ReactNode;
}) {
  const [count, setCount] = useState(defaultCount);
  return (
    <PendingGradeProvider count={count}>
      <Suspense fallback={null}>
        <PendingGradeSync defaultCount={defaultCount} practiceCount={practiceCount} onCount={setCount} />
      </Suspense>
      {children}
    </PendingGradeProvider>
  );
}
