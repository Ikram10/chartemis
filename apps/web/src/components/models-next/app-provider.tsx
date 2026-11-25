"use client";

import type { ReactNode } from "react";
import { applyModelOps, applyTagOps, createModel, deleteModel, reorderModels, setModelArchived } from "@/lib/models/actions";
import { ModelsProvider, type ModelsBackend, type ModelsInit } from "./store";

/** The signed-in backend: every change goes through a server action to migration 0015. */
const APP_BACKEND: ModelsBackend = {
  basePath: "/models",
  tagsPath: "/settings/tags",
  local: false,
  saveModelOps: applyModelOps,
  saveTagOps: applyTagOps,
  create: createModel,
  setArchived: setModelArchived,
  reorder: reorderModels,
  remove: deleteModel,
};

/** The Models screens on the data this request loaded (no trades yet, so every figure is "—"). */
export function AppModelsProvider({ init, children }: { init: ModelsInit; children: ReactNode }) {
  return (
    <ModelsProvider init={init} backend={APP_BACKEND}>
      {children}
    </ModelsProvider>
  );
}
