import { ModelsStarter } from "@/components/models/models-starter";
import { APP_MODELS_LAB_PATH, LAB_SEEDED, LabModelsFrame } from "@/lab/app-models";

/** The real Models page on day one: the three seeded models, no trades. */
export default function LabAppModels() {
  return (
    <LabModelsFrame>
      <ModelsStarter models={LAB_SEEDED.models.map(({ slug, name }) => ({ slug, name }))} basePath={APP_MODELS_LAB_PATH} />
    </LabModelsFrame>
  );
}
