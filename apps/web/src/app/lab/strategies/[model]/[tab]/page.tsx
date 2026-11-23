import { notFound } from "next/navigation";
import { ModelsPage } from "@/components/models/models-page";
import { MODEL_SLUGS, MODEL_TAB_SEGMENTS, type ModelSlug, type ModelTabSegment } from "@/lab/models-data";

export function generateStaticParams() {
  return MODEL_SLUGS.flatMap((model) => MODEL_TAB_SEGMENTS.map((tab) => ({ model, tab })));
}

export default async function LabModelTabPage({ params }: PageProps<"/lab/strategies/[model]/[tab]">) {
  const { model, tab } = await params;
  if (!MODEL_SLUGS.includes(model as ModelSlug) || !MODEL_TAB_SEGMENTS.includes(tab as ModelTabSegment)) notFound();
  return <ModelsPage slug={model as ModelSlug} tab={tab as ModelTabSegment} />;
}
