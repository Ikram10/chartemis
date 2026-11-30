import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Symbols · Reports" };

export default function ReportsSymbolsPage({ searchParams }: PageProps<"/reports/symbols">) {
  return <LiveReportsPage tab="symbols" searchParams={searchParams} />;
}
