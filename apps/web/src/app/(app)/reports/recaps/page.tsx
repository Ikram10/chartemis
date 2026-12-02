import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Recaps · Reports" };

export default function ReportsRecapsPage({ searchParams }: PageProps<"/reports/recaps">) {
  return <LiveReportsPage tab="recaps" searchParams={searchParams} />;
}
