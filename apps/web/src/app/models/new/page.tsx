import type { Metadata } from "next";
import { Suspense } from "react";
import { AppModelsProvider } from "@/components/models-next/app-provider";
import { NextModelsFrame } from "@/components/models-next/frame";
import { NewModelChooser } from "@/components/models-next/new-model";
import { ModelsListSkeleton } from "@/components/models-next/skeletons";
import { loadLibrary } from "@/lib/models/data";
import { STARTER_SETUPS, STARTER_TEMPLATES } from "@/lib/models/templates";

export const metadata: Metadata = { title: "New model · Models" };

export default function NewModelRoute() {
  return (
    <NextModelsFrame variant="app" basePath="/models" title="New model" back>
      <Suspense fallback={<ModelsListSkeleton />}>
        <Chooser />
      </Suspense>
    </NextModelsFrame>
  );
}

async function Chooser() {
  const data = await loadLibrary("/models/new");
  return (
    <AppModelsProvider init={{ ...data, templates: STARTER_TEMPLATES, setups: STARTER_SETUPS }}>
      <NewModelChooser mode="page" />
    </AppModelsProvider>
  );
}
