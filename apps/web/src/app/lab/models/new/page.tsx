import type { Metadata } from "next";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NewModelChooser } from "@/components/models-next/new-model";
import { LAB_MODELS_PATH } from "@/lab/next-models-lab";
import { LabModelsProvider } from "@/lab/next-models-provider";

export const metadata: Metadata = { title: "New model · Lab" };

export default function LabNewModelPage() {
  return (
    <NextModelsFrame basePath={LAB_MODELS_PATH} title="New model" back>
      <LabModelsProvider>
        <NewModelChooser mode="page" />
      </LabModelsProvider>
    </NextModelsFrame>
  );
}
