import type { Metadata } from "next";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NewModelChooser } from "@/components/models-next/new-model";

export const metadata: Metadata = { title: "New model · 3R lab" };

export default function NextNewModelPage() {
  return (
    <NextModelsFrame title="New model" back>
      <NewModelChooser mode="page" />
    </NextModelsFrame>
  );
}
