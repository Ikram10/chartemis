import type { Route } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { carriedQuery } from "@/lib/analytics/filter-params";

/** `/reports` opens Performance, keeping the URL's filters and date range. */
export default function ReportsIndex({ searchParams }: PageProps<"/reports">) {
  return (
    <Suspense fallback={null}>
      <ToPerformance searchParams={searchParams} />
    </Suspense>
  );
}

async function ToPerformance({ searchParams }: { searchParams: PageProps<"/reports">["searchParams"] }): Promise<never> {
  const q = carriedQuery(await searchParams);
  redirect(`/reports/performance${q ? `?${q}` : ""}` as Route);
}
