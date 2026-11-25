import type { Metadata } from "next";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NewModelChooser } from "@/components/models-next/new-model";

export const metadata: Metadata = { title: "Models, first visit · 3R lab" };

export default function NextModelsEmptyPage() {
  return (
    <NextModelsFrame title="Models">
      <NewModelChooser mode="empty" />
    </NextModelsFrame>
  );
}
