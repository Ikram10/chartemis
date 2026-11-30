import { Suspense } from "react";
import { LabLiveReports } from "../../lab-live-reports";

export function generateStaticParams() {
  return [{ id: "weekly-2026-11-02" }, { id: "weekly-2026-11-09" }];
}

/** One live recap (5D-ii) on the fixture month: the recaps due at 19 Nov 2026. */
export default async function LabAppShellRecap({ params, searchParams }: PageProps<"/lab/app-shell/reports/recaps/[id]">) {
  const { id } = await params;
  return (
    <Suspense fallback={null}>
      <LabLiveReports tab="recaps" category={id} searchParams={searchParams} />
    </Suspense>
  );
}
