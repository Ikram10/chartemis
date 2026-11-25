import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NextModelPage } from "@/components/models-next/model-page";

export const metadata: Metadata = { title: "Rules, save states · 3R lab" };
export const generateStaticParams = () => ["failed", "conflict"].map((state) => ({ slug: "slq", tab: "rules", state }));

/** The rules editor opened in a save state: "failed" (Retry) or "conflict" (changed in another tab). */
export default async function NextRulesStatePage({ params }: PageProps<"/lab/next/models/[slug]/[tab]/[state]">) {
  const { slug, tab, state } = await params;
  if (tab !== "rules" || (state !== "failed" && state !== "conflict")) notFound();
  return (
    <NextModelsFrame>
      <NextModelPage id={slug} tab="rules" initialStatus={state} />
    </NextModelsFrame>
  );
}
