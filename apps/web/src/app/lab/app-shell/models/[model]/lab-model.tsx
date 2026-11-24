import { notFound } from "next/navigation";
import { ModelDetail, type ModelTab } from "@/components/models/model-detail";
import { APP_MODELS_LAB_PATH, LAB_SEEDED, LabModelsFrame } from "@/lab/app-models";
import { appModelView } from "@/lib/models/mapping";
import { isModelTab } from "@/lib/models/slugs";

/** A seeded model's real detail page before any trade: the saved rubric, every figure "—". */
export function LabAppModel({ model, tab }: { model: string; tab?: string }) {
  const saved = LAB_SEEDED.models.find((m) => m.slug === model);
  if (!saved || (tab !== undefined && !isModelTab(tab))) notFound();
  return (
    <LabModelsFrame>
      <ModelDetail view={appModelView(saved, LAB_SEEDED.taxonomy, APP_MODELS_LAB_PATH, LAB_SEEDED.taxonomyVersion)} tab={(tab ?? "overview") as ModelTab} />
    </LabModelsFrame>
  );
}
