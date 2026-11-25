import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NextModelPage } from "@/components/models-next/model-page";
import { isNextModelTab, NEXT_MODEL_TABS } from "@/components/models-next/tabs";

export const metadata: Metadata = { title: "Model · 3R lab" };
export const generateStaticParams = () => ["slq", "smc", "smc-2-0"].flatMap((slug) => NEXT_MODEL_TABS.filter((t) => t !== "overview").map((tab) => ({ slug, tab })));

export default async function NextModelTabPage({ params }: PageProps<"/lab/next/models/[slug]/[tab]">) {
  const { slug, tab } = await params;
  if (!isNextModelTab(tab)) notFound();
  return (
    <NextModelsFrame>
      <NextModelPage id={slug} tab={tab} />
    </NextModelsFrame>
  );
}
