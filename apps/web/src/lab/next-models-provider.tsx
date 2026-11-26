"use client";

import { useState, type ReactNode } from "react";
import { ModelsProvider } from "@/components/models-next/store";
import { emptyLabModelsStore, LAB_BACKEND, LAB_FIGURES, labModelsStore } from "./next-models-lab";

/** The Models screens on the lab's session store (or, for the first visit, an empty one). */
export function LabModelsProvider({ empty = false, children }: { empty?: boolean; children: ReactNode }) {
  const [store] = useState(() => (empty ? emptyLabModelsStore() : labModelsStore()));
  return (
    <ModelsProvider store={store} backend={LAB_BACKEND} figures={LAB_FIGURES}>
      {children}
    </ModelsProvider>
  );
}
