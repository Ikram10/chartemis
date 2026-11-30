import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Compare · Reports" };

export default function ReportsComparePage({ searchParams }: PageProps<"/reports/compare">) {
  return <LiveReportsPage tab="compare" searchParams={searchParams} />;
}
