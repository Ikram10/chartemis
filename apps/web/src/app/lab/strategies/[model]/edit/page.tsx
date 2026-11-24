import { notFound } from "next/navigation";
import { ModelEditor } from "@/components/models/model-editor";
import { LabModelsEditPage } from "@/components/models/models-edit-page";
import { labEditorProps } from "@/lab/model-editing-data";
import { MODEL_SLUGS, type ModelSlug } from "@/lab/models-data";

export function generateStaticParams() {
  return MODEL_SLUGS.map((model) => ({ model }));
}

export default async function LabModelEditPage({ params }: PageProps<"/lab/strategies/[model]/edit">) {
  const { model } = await params;
  if (!MODEL_SLUGS.includes(model as ModelSlug)) notFound();
  return (
    <LabModelsEditPage>
      <ModelEditor {...labEditorProps(model as ModelSlug)} />
    </LabModelsEditPage>
  );
}
