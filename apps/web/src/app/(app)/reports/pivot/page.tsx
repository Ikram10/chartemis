import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Pivot grid · Reports" };

export default function ReportsPivotPage({ searchParams }: PageProps<"/reports/pivot">) {
  return <LiveReportsPage tab="pivot" searchParams={searchParams} />;
}
