import { notFound } from "next/navigation";
import { ModelsPage } from "@/components/models/models-page";
import { MODEL_SLUGS, type ModelSlug } from "@/lab/models-data";

export function generateStaticParams() {
  return MODEL_SLUGS.map((model) => ({ model }));
}

export default async function LabModelPage({ params }: PageProps<"/lab/strategies/[model]">) {
  const { model } = await params;
  if (!MODEL_SLUGS.includes(model as ModelSlug)) notFound();
  return <ModelsPage slug={model as ModelSlug} tab="overview" />;
}
