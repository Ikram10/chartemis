import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NextModelPage } from "@/components/models-next/model-page";
import { LAB_MODELS_PATH } from "@/lab/next-models-lab";
import { LabModelsProvider } from "@/lab/next-models-provider";

export const metadata: Metadata = { title: "Rules, save states · Lab" };
export const generateStaticParams = () => ["failed", "conflict"].map((state) => ({ slug: "slq", tab: "rules", state }));

/** The rules editor opened in a save state: "failed" (Retry) or "conflict" (changed in another tab). */
export default async function LabRulesStatePage({ params }: PageProps<"/lab/models/[slug]/[tab]/[state]">) {
  const { slug, tab, state } = await params;
  if (tab !== "rules" || (state !== "failed" && state !== "conflict")) notFound();
  return (
    <NextModelsFrame basePath={LAB_MODELS_PATH}>
      <LabModelsProvider>
        <NextModelPage slug={slug} tab="rules" initialStatus={state} />
      </LabModelsProvider>
    </NextModelsFrame>
  );
}
