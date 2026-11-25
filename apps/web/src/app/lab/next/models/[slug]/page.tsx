import type { Metadata } from "next";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NextModelPage } from "@/components/models-next/model-page";

export const metadata: Metadata = { title: "Model · 3R lab" };
export const generateStaticParams = () => ["slq", "smc", "smc-2-0"].map((slug) => ({ slug }));

export default async function NextModelOverviewPage({ params }: PageProps<"/lab/next/models/[slug]">) {
  const { slug } = await params;
  return (
    <NextModelsFrame>
      <NextModelPage id={slug} tab="overview" />
    </NextModelsFrame>
  );
}
