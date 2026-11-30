import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LAB_LIVE_CATEGORIES } from "@/lab/reports-figures";
import { LabLiveReports } from "../../lab-live-reports";

export function generateStaticParams() {
  return LAB_LIVE_CATEGORIES.map((c) => ({ category: c.id }));
}

/** A live tag report (5C-ii) on the fixture month. */
export default async function LabAppShellTagReport({ params, searchParams }: PageProps<"/lab/app-shell/reports/tags/[category]">) {
  const { category } = await params;
  if (!LAB_LIVE_CATEGORIES.some((c) => c.id === category)) notFound();
  return (
    <Suspense fallback={null}>
      <LabLiveReports tab="tags" category={category} searchParams={searchParams} />
    </Suspense>
  );
}
