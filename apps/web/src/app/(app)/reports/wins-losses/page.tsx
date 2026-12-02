import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Wins vs losses · Reports" };

export default function ReportsWinsLossesPage({ searchParams }: PageProps<"/reports/wins-losses">) {
  return <LiveReportsPage tab="wins-losses" searchParams={searchParams} />;
}
