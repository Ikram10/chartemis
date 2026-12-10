import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Grades · Reports" };

export default function ReportsGradesPage({ searchParams }: PageProps<"/reports/grades">) {
  return <LiveReportsPage tab="grades" searchParams={searchParams} />;
}
