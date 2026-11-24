import { notFound } from "next/navigation";
import { LabModelsEditPage } from "@/components/models/models-edit-page";
import { VersionDetail } from "@/components/models/version-detail";
import { labVersionDetail } from "@/lab/model-editing-data";
import type { ModelSlug } from "@/lab/models-data";

/** A version's page: only SLQ's versions 1 and 2 (a lab sample) exist in the lab. */
export function generateStaticParams() {
  return [
    { model: "slq", tab: "versions", sub: "1" },
    { model: "slq", tab: "versions", sub: "2" },
  ];
}

export default async function LabModelVersionPage({ params }: PageProps<"/lab/strategies/[model]/[tab]/[sub]">) {
  const { model, tab, sub } = await params;
  const detail = tab === "versions" && /^\d+$/.test(sub) ? labVersionDetail(model as ModelSlug, Number(sub)) : null;
  if (!detail) notFound();
  return (
    <LabModelsEditPage>
      <VersionDetail {...detail} />
    </LabModelsEditPage>
  );
}
