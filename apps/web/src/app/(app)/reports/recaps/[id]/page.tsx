import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { parseRecapId } from "@/lib/reports/recaps";
import { LiveReportsPage, ReportsPageSkeleton } from "../../live-reports-page";

export const metadata: Metadata = { title: "Recap · Reports" };

/** One monthly recap (5D-ii); a weekly one is the Weekly review now, so old links lead there. Computed from your trades on read; opening it marks it viewed (0026). */
export default function ReportsRecapPage({ params, searchParams }: PageProps<"/reports/recaps/[id]">) {
  return (
    <Suspense fallback={<ReportsPageSkeleton tab="recaps" />}>
      <RecapPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function RecapPage({ params, searchParams }: PageProps<"/reports/recaps/[id]">) {
  const { id } = await params;
  const recap = parseRecapId(id);
  if (!recap) notFound();
  if (recap.kind === "weekly") permanentRedirect(`/review/${recap.from}`);
  return <LiveReportsPage tab="recaps" category={id} searchParams={searchParams} />;
}
