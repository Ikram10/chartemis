import type { Metadata } from "next";
import { Headlines } from "@/components/models/models-list";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NextModelsList } from "@/components/models-next/models-list";

export const metadata: Metadata = { title: "Models · 3R lab" };

export default function NextModelsPage() {
  return (
    <NextModelsFrame title="Models">
      <Headlines />
      <NextModelsList />
    </NextModelsFrame>
  );
}
