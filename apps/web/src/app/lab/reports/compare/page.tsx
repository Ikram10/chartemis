import { ReportsPage } from "@/lab/reports-page";

/** Compare on the fixture month: the sample (EUR/USD against USD/CAD), or the groups in the URL. */
export default function LabReportsComparePage({ searchParams }: PageProps<"/lab/reports/compare">) {
  return <ReportsPage tab="compare" params={searchParams} />;
}
