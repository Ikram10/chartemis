import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Risk · Reports" };

export default function ReportsRiskPage({ searchParams }: PageProps<"/reports/risk">) {
  return <LiveReportsPage tab="risk" searchParams={searchParams} />;
}
