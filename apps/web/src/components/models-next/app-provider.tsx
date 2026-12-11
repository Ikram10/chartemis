"use client";

import { useMemo, type ReactNode } from "react";
import type { ModelFiguresData } from "@/lib/models/figures-data";
import { applyModelOps, applyTagOps, createModel, deleteModel, reorderModels, setModelArchived, setRuleAutoCheck } from "@/lib/models/actions";
import { ModelsProvider, NO_FIGURES, type ModelFigures, type ModelsBackend, type ModelsInit } from "./store";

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
  setAutoCheck: setRuleAutoCheck,
};

/** The server's per-model figures as the store reads them; a model with no trades has none ("—"). */
function figuresOf(data: Readonly<Record<string, ModelFiguresData>>): ModelFigures {
  return {
    sampleNote: null,
    rOnly: true,
    model: (e) => (data[e.model.id]?.stats ? { stats: data[e.model.id]!.stats!, discipline: data[e.model.id]!.discipline } : null),
    rules: (e) => new Map(data[e.model.id]?.rules ?? []),
    section: (e, groupId) => data[e.model.id]?.sections[groupId] ?? { passed: 0, decided: 0 },
    trades: (e) => data[e.model.id]?.trades ?? [],
    missed: (e) => data[e.model.id]?.missed ?? [],
  };
}

/** The Models screens on the data this request loaded, with figures from your graded trades (4C-ii). */
export function AppModelsProvider({ init, figures, children }: { init: ModelsInit; figures?: Readonly<Record<string, ModelFiguresData>>; children: ReactNode }) {
  const f = useMemo(() => (figures ? figuresOf(figures) : NO_FIGURES), [figures]);
  return (
    <ModelsProvider init={init} backend={APP_BACKEND} figures={f}>
      {children}
    </ModelsProvider>
  );
}
