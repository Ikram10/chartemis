import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Performance · Reports" };

export default function ReportsPerformancePage({ searchParams }: PageProps<"/reports/performance">) {
  return <LiveReportsPage tab="performance" searchParams={searchParams} />;
}
