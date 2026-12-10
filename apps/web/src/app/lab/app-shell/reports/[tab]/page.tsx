import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LabLiveReports, type LabLiveTab } from "../lab-live-reports";

const TABS: readonly LabLiveTab[] = ["performance", "overview", "models", "day-time", "symbols", "grades", "risk", "wins-losses", "psychology", "what-if", "pivot", "custom-stats", "compare", "calendar", "recaps", "empty"];

export function generateStaticParams() {
  return TABS.map((tab) => ({ tab }));
}

/** The live Reports tabs (5C-ii) on the fixture month. */
export default async function LabAppShellReports({ params, searchParams }: PageProps<"/lab/app-shell/reports/[tab]">) {
  const { tab } = await params;
  if (!(TABS as readonly string[]).includes(tab)) notFound();
  return (
    <Suspense fallback={null}>
      <LabLiveReports tab={tab as LabLiveTab} searchParams={searchParams} />
    </Suspense>
  );
}
