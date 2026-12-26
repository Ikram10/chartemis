import type { Route } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { carriedQuery, type ParamsInput } from "@/lib/analytics/filter-params";

/** Overview joined Performance (25 Dec 2026): an old link opens it, keeping the filters and date range. */
export default function ReportsOverviewPage({ searchParams }: { searchParams: Promise<ParamsInput> }) {
  return (
    <Suspense fallback={null}>
      <ToPerformance searchParams={searchParams} />
    </Suspense>
  );
}

async function ToPerformance({ searchParams }: { searchParams: Promise<ParamsInput> }): Promise<never> {
  const q = carriedQuery(await searchParams);
  redirect(`/reports/performance${q ? `?${q}` : ""}` as Route);
}
