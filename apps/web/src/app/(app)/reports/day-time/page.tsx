import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Day & time · Reports" };

export default function ReportsDayTimePage({ searchParams }: PageProps<"/reports/day-time">) {
  return <LiveReportsPage tab="day-time" searchParams={searchParams} />;
}
