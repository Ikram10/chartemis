import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Calendar · Reports" };

export default function ReportsCalendarPage({ searchParams }: PageProps<"/reports/calendar">) {
  return <LiveReportsPage tab="calendar" searchParams={searchParams} />;
}
