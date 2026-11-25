import { MODEL_LABELS } from "@chartemis/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ModelTabBody } from "@/components/models/model-detail";
import { ModelTabSkeleton } from "@/components/models/skeletons";
import { loadDraftMarker, loadModelsFor } from "@/lib/models/data";
import { appModelView } from "@/lib/models/mapping";
import { isModelSlug, isModelTab, modelOfSlug, type ModelSlug } from "@/lib/models/slugs";
import { MODEL_TAB_LABEL, type ModelTab } from "@/lib/models/tabs";

/** "SLQ · Rules · Models", so each tab has its own title and the route change is announced. */
export function modelTitle(model: string, tab?: string): Metadata {
  if (!isModelSlug(model) || (tab !== undefined && !isModelTab(tab))) return { title: "Models" };
  return { title: `${MODEL_LABELS[modelOfSlug(model)]} · ${MODEL_TAB_LABEL[(tab ?? "overview") as ModelTab]} · Models` };
}

/** One tab's content under the model's layout. An unknown model or tab is not found. */
export function ModelTabRoute({ model, tab }: { model: string; tab?: string }) {
  if (!isModelSlug(model) || (tab !== undefined && !isModelTab(tab))) notFound();
  const which = (tab ?? "overview") as ModelTab;
  return (
    <Suspense fallback={<ModelTabSkeleton tab={which} />}>
      <Body model={model} tab={which} />
    </Suspense>
  );
}

async function Body({ model, tab }: { model: ModelSlug; tab: ModelTab }) {
  // Only the Rules and Versions tabs say whether a draft is open.
  const [data, draft] = await Promise.all([loadModelsFor(`/models/${model}`), tab === "rules" || tab === "versions" ? loadDraftMarker(model) : null]);
  const saved = data.models.find((m) => m.slug === model);
  // Every account has its three models once seeded, so a missing one is a fault, not a 404.
  if (!saved) throw new Error("Model not found for this account");
  return <ModelTabBody view={appModelView(saved, data.taxonomy, "/models", data.taxonomyVersion, draft)} tab={tab} />;
}
