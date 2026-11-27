import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppModelPage } from "@/components/models-next/app-model-page";
import { AppModelsProvider } from "@/components/models-next/app-provider";
import { NextModelsFrame } from "@/components/models-next/frame";
import { ModelPageSkeleton } from "@/components/models-next/skeletons";
import { loadLibrary } from "@/lib/models/data";
import { tryLoadModelFigures } from "@/lib/models/figures";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";

/**
 * A model's page, drawn once for all its tabs: the tab comes from the URL, so switching tabs keeps
 * the header, the rules editor's Undo and anything still saving. The tab pages only name the tab.
 */
export default function ModelLayout({ children, params }: LayoutProps<"/models/[slug]">) {
  return (
    <NextModelsFrame variant="app" basePath="/models">
      <Suspense fallback={<ModelPageSkeleton />}>
        <Model params={params} />
      </Suspense>
      {/* The tab pages only check the tab (an unknown one is not found); they draw nothing. */}
      <Suspense fallback={null}>{children}</Suspense>
    </NextModelsFrame>
  );
}

async function Model({ params }: { params: LayoutProps<"/models/[slug]">["params"] }) {
  const { slug } = await params;
  const data = await loadLibrary(`/models/${slug}`);
  if (!data.entries.some((e) => e.slug === slug)) notFound();
  // After the sign-in check in loadLibrary: the figures from your graded trades (4C-ii).
  const figures = (await tryLoadModelFigures(settingsOrEmpty(await loadTradingSettings(`/models/${slug}`)).timeZone)) ?? undefined;
  return (
    <AppModelsProvider init={{ ...data, templates: [], setups: [] }} figures={figures}>
      <AppModelPage slug={slug} />
    </AppModelsProvider>
  );
}
