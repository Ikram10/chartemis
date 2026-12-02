import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Custom stats · Reports" };

export default function ReportsCustomStatsPage({ searchParams }: PageProps<"/reports/custom-stats">) {
  return <LiveReportsPage tab="custom-stats" searchParams={searchParams} />;
}
