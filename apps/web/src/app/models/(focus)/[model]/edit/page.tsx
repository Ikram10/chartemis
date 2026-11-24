import { MODEL_LABELS } from "@chartemis/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppModelEditor } from "@/components/models/app-model-editor";
import { ModelsEditFrame } from "@/components/models/models-edit-page";
import { ModelTabSkeleton } from "@/components/models/skeletons";
import { AppShell } from "@/components/shell/app-shell";
import { loadEditorFor } from "@/lib/models/data";
import { isModelSlug, MODEL_SLUGS, modelOfSlug, type ModelSlug } from "@/lib/models/slugs";

export function generateStaticParams() {
  return MODEL_SLUGS.map((model) => ({ model }));
}

export async function generateMetadata({ params }: PageProps<"/models/[model]/edit">): Promise<Metadata> {
  const { model } = await params;
  return { title: isModelSlug(model) ? `Edit ${MODEL_LABELS[modelOfSlug(model)]} · Models` : "Models" };
}

/** The draft editor (Phase 3C-i): the frame at once, the draft streamed in. A visit writes nothing. */
export default async function ModelEditPage({ params }: PageProps<"/models/[model]/edit">) {
  const { model } = await params;
  if (!isModelSlug(model)) notFound();
  return (
    <AppShell active="strategies" variant="app">
      <ModelsEditFrame>
        <Suspense fallback={<ModelTabSkeleton tab="rules" />}>
          <Editor slug={model} />
        </Suspense>
      </ModelsEditFrame>
    </AppShell>
  );
}

async function Editor({ slug }: { slug: ModelSlug }) {
  const data = await loadEditorFor(slug);
  return <AppModelEditor slug={slug} model={data.saved.model} name={data.saved.name} base={data.base} draft={data.draft} taxonomy={data.taxonomy} draftStarted={data.draftStarted} />;
}
