import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { parseRecapId } from "@/lib/reports/recaps";
import { LiveReportsPage, ReportsPageSkeleton } from "../../live-reports-page";

export const metadata: Metadata = { title: "Recap · Reports" };

/** One recap (5D-ii): computed from your trades on read; opening it marks it viewed (0026). */
export default function ReportsRecapPage({ params, searchParams }: PageProps<"/reports/recaps/[id]">) {
  return (
    <Suspense fallback={<ReportsPageSkeleton tab="recaps" />}>
      <RecapPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function RecapPage({ params, searchParams }: PageProps<"/reports/recaps/[id]">) {
  const { id } = await params;
  if (!parseRecapId(id)) notFound();
  return <LiveReportsPage tab="recaps" category={id} searchParams={searchParams} />;
}
