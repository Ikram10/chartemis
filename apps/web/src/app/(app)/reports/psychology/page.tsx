import type { Metadata } from "next";
import { LiveReportsPage } from "../live-reports-page";

export const metadata: Metadata = { title: "Mood & psychology · Reports" };

export default function ReportsPsychologyPage({ searchParams }: PageProps<"/reports/psychology">) {
  return <LiveReportsPage tab="psychology" searchParams={searchParams} />;
}
