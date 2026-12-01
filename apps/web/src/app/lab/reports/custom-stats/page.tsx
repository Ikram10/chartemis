import { ReportsPage } from "@/lab/reports-page";

/** Custom stats on the fixture month (`?cond=after-losses&n=1`). */
export default function LabCustomStatsPage({ searchParams }: PageProps<"/lab/reports/custom-stats">) {
  return <ReportsPage tab="custom-stats" params={searchParams} />;
}
