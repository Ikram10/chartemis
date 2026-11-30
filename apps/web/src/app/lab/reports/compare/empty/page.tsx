import { ReportsPage } from "@/lab/reports-page";

/** Compare before Generate report; Generate with groups compares them here. */
export default async function LabReportsCompareEmptyPage({ searchParams }: PageProps<"/lab/reports/compare/empty">) {
  return <ReportsPage tab="compare" compareGenerated={false} params={await searchParams} />;
}
