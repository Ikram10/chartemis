import type { Metadata } from "next";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NextModelPage } from "@/components/models-next/model-page";
import { LAB_MODELS_PATH } from "@/lab/next-models-lab";
import { LabModelsProvider } from "@/lab/next-models-provider";

export const metadata: Metadata = { title: "Model · Lab" };
export const generateStaticParams = () => ["slq", "traditional-smc", "smc-2-0"].map((slug) => ({ slug }));

export default async function LabModelOverviewPage({ params }: PageProps<"/lab/models/[slug]">) {
  const { slug } = await params;
  return (
    <NextModelsFrame basePath={LAB_MODELS_PATH}>
      <LabModelsProvider>
        <NextModelPage slug={slug} tab="overview" />
      </LabModelsProvider>
    </NextModelsFrame>
  );
}
