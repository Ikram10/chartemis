import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountControl, UnitControl } from "@/components/accounts/header-controls";
import { ModelsFrame } from "@/components/models/models-frame";
import { ModelsStarter } from "@/components/models/models-starter";
import { ModelsStarterSkeleton } from "@/components/models/skeletons";
import { loadModelsFor } from "@/lib/models/data";

/**
 * Models (Phase 3B): the Gate D empty Models screen on the real shell. The three models are seeded on
 * the first visit; headline cards and the full table come with trades.
 */
export const metadata: Metadata = { title: "Models" };

export default function ModelsRoute() {
  return (
    <ModelsFrame account={<AccountControl pathname="/models" />} viewMode={<UnitControl pathname="/models" />}>
      <Suspense fallback={<ModelsStarterSkeleton />}>
        <List />
      </Suspense>
    </ModelsFrame>
  );
}

async function List() {
  const data = await loadModelsFor("/models");
  return <ModelsStarter models={data.models.map(({ slug, name }) => ({ slug, name }))} basePath="/models" />;
}
