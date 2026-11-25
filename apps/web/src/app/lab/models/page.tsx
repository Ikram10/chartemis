import type { Metadata } from "next";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NextModelsList } from "@/components/models-next/models-list";
import { LAB_MODELS_PATH } from "@/lab/next-models-lab";
import { Headlines } from "@/lab/models-headlines";
import { LabModelsProvider } from "@/lab/next-models-provider";

export const metadata: Metadata = { title: "Models · Lab" };

export default function LabModelsPage() {
  return (
    <NextModelsFrame basePath={LAB_MODELS_PATH} title="Models">
      <LabModelsProvider>
        <Headlines />
        <NextModelsList />
      </LabModelsProvider>
    </NextModelsFrame>
  );
}
