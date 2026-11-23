import { ReportsPage } from "@/components/reports/reports-page";

/** Compare before Generate report. */
export default function LabReportsCompareEmptyPage() {
  return <ReportsPage tab="compare" compareGenerated={false} />;
}
