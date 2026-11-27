import type { Metadata } from "next";
import { Suspense } from "react";
import { AppModelsProvider } from "@/components/models-next/app-provider";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NextModelsList } from "@/components/models-next/models-list";
import { NewModelChooser } from "@/components/models-next/new-model";
import { ModelsListSkeleton } from "@/components/models-next/skeletons";
import { loadLibrary } from "@/lib/models/data";
import { listFigures, tryLoadModelFigures } from "@/lib/models/figures";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";
import { STARTER_SETUPS, STARTER_TEMPLATES } from "@/lib/models/templates";

/** Models (3R-i-c): your models, or, before the first one, the templates and the London/NY FX setup. */
export const metadata: Metadata = { title: "Models" };

export default function ModelsRoute() {
  return (
    <NextModelsFrame variant="app" basePath="/models" title="Models">
      <Suspense fallback={<ModelsListSkeleton />}>
        <List />
      </Suspense>
    </NextModelsFrame>
  );
}

async function List() {
  const data = await loadLibrary("/models");
  // After the sign-in check in loadLibrary: the figures from your graded trades (4C-ii).
  const all = data.entries.length ? await tryLoadModelFigures(settingsOrEmpty(await loadTradingSettings("/models")).timeZone) : {};
  const figures = all ? listFigures(all) : undefined;
  return (
    <AppModelsProvider init={{ ...data, templates: STARTER_TEMPLATES, setups: STARTER_SETUPS }} figures={figures}>
      {data.entries.length ? <NextModelsList /> : <NewModelChooser mode="empty" />}
    </AppModelsProvider>
  );
}
