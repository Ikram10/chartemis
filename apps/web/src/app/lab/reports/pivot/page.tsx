import { ReportsPage } from "@/lab/reports-page";

/** The pivot grid on the fixture month (`?rows=model&cols=weekday&metric=netR`). */
export default function LabPivotPage({ searchParams }: PageProps<"/lab/reports/pivot">) {
  return <ReportsPage tab="pivot" params={searchParams} />;
}
