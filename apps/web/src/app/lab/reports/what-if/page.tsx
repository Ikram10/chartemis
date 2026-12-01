import { ReportsPage } from "@/lab/reports-page";

/** What-If on the fixture month; the controls are in the URL (`?target=2&skip=SLQ&cutoff=13:00`). */
export default function LabWhatIfPage({ searchParams }: PageProps<"/lab/reports/what-if">) {
  return <ReportsPage tab="what-if" params={searchParams} />;
}
