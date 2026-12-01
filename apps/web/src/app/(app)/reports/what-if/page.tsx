import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "What-If · Reports" };

export default function ReportsWhatIfPage({ searchParams }: PageProps<"/reports/what-if">) {
  return <LiveReportsPage tab="what-if" searchParams={searchParams} />;
}
