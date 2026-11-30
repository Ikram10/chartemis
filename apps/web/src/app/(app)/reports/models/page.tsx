import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Models and rules · Reports" };

export default function ReportsModelsPage({ searchParams }: PageProps<"/reports/models">) {
  return <LiveReportsPage tab="models" searchParams={searchParams} />;
}
