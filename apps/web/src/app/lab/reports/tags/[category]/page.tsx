import { notFound } from "next/navigation";
import { ReportsPage } from "@/lab/reports-page";
import { TAG_REPORT_CATEGORIES } from "@/lab/reports-data";

export function generateStaticParams() {
  return TAG_REPORT_CATEGORIES.map((c) => ({ category: c.id }));
}

export default async function LabReportsTagsPage({ params }: PageProps<"/lab/reports/tags/[category]">) {
  const { category } = await params;
  if (!TAG_REPORT_CATEGORIES.some((c) => c.id === category)) notFound();
  return <ReportsPage tab="tags" category={category} />;
}
