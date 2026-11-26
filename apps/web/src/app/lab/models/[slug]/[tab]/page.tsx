import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NextModelPage } from "@/components/models-next/model-page";
import { isNextModelTab, NEXT_MODEL_TABS } from "@/components/models-next/tabs";
import { LAB_MODELS_PATH } from "@/lab/next-models-lab";
import { LabModelsProvider } from "@/lab/next-models-provider";

export const metadata: Metadata = { title: "Model · Lab" };
export const generateStaticParams = () =>
  ["slq", "traditional-smc", "smc-2-0"].flatMap((slug) => NEXT_MODEL_TABS.filter((t) => t !== "overview").map((tab) => ({ slug, tab })));

export default async function LabModelTabPage({ params }: PageProps<"/lab/models/[slug]/[tab]">) {
  const { slug, tab } = await params;
  if (!isNextModelTab(tab)) notFound();
  return (
    <NextModelsFrame basePath={LAB_MODELS_PATH}>
      <LabModelsProvider>
        <NextModelPage slug={slug} tab={tab} />
      </LabModelsProvider>
    </NextModelsFrame>
  );
}
