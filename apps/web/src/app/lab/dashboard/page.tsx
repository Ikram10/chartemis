import { Suspense } from "react";
import { DashboardPage } from "@/components/dashboard/dashboard-page";

/** Reads the lab query (`?filters=open`, `?rail=collapsed`, `?scores=health|rules-vs-results`) at request time. */
async function WithQuery({ searchParams }: { searchParams: PageProps<"/lab/dashboard">["searchParams"] }) {
  const { filters, rail, scores } = await searchParams;
  const scoresTab = scores === "health" ? "health" : scores === "rules-vs-results" ? "rules-vs-results" : undefined;
  return <DashboardPage filtersOpen={filters === "open"} collapsed={rail === "collapsed" ? true : undefined} scoresTab={scoresTab} />;
}

export default function LabDashboardPage({ searchParams }: PageProps<"/lab/dashboard">) {
  // The prerendered Dashboard is the fallback, so the page shows at once; the query only adds state.
  return (
    <Suspense fallback={<DashboardPage />}>
      <WithQuery searchParams={searchParams} />
    </Suspense>
  );
}
