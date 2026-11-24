import { notFound } from "next/navigation";
import { ModelEditor } from "@/components/models/model-editor";
import { LabModelsEditPage } from "@/components/models/models-edit-page";
import { labEditorProps } from "@/lab/model-editing-data";
import { MODEL_SLUGS, type ModelSlug } from "@/lab/models-data";

export function generateStaticParams() {
  return MODEL_SLUGS.map((model) => ({ model }));
}

/** The editor with the publish dialog open (Phase 3C, Checkpoint A). */
export default async function LabModelPublishPage({ params }: PageProps<"/lab/strategies/[model]/edit/publish">) {
  const { model } = await params;
  if (!MODEL_SLUGS.includes(model as ModelSlug)) notFound();
  return (
    <LabModelsEditPage>
      <ModelEditor {...labEditorProps(model as ModelSlug, true)} />
    </LabModelsEditPage>
  );
}
