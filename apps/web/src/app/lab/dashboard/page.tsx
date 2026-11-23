import { Suspense } from "react";
import { DashboardPage } from "@/components/dashboard/dashboard-page";

/** Reads the lab query (`?filters=open`, `?rail=collapsed`) at request time. */
async function WithQuery({ searchParams }: { searchParams: PageProps<"/lab/dashboard">["searchParams"] }) {
  const { filters, rail } = await searchParams;
  return <DashboardPage filtersOpen={filters === "open"} collapsed={rail === "collapsed" ? true : undefined} />;
}

export default function LabDashboardPage({ searchParams }: PageProps<"/lab/dashboard">) {
  // The prerendered Dashboard is the fallback, so the page shows at once; the query only adds state.
  return (
    <Suspense fallback={<DashboardPage />}>
      <WithQuery searchParams={searchParams} />
    </Suspense>
  );
}
