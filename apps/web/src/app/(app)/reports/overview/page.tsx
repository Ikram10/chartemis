import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Overview · Reports" };

export default function ReportsOverviewPage({ searchParams }: PageProps<"/reports/overview">) {
  return <LiveReportsPage tab="overview" searchParams={searchParams} />;
}
