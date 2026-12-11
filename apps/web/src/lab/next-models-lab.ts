"use client";

/**
 * The Models lab (fixtures only, nothing is saved): the shared Models store with a backend that
 * pretends to save ("Saving…" then "Saved"), seeded from the templates, and the fixture month's
 * figures. One store lives for the browser session, so models added in the lab stay while you
 * move between lab pages; the first-visit page gets an empty store of its own.
 */
import { MODEL_TEMPLATES, SETUP_TEMPLATES, TAG_LIBRARY_TEMPLATE, type ModelTemplateKey } from "@chartemis/core";
import type { StoreApi } from "zustand";
import { createModelsStore, type ModelEntry, type ModelFigures, type ModelsBackend, type ModelsInit, type ModelsState } from "@/components/models-next/store";
import { modelStats } from "./models-data";
import { withSampleAuto } from "./sample-auto";
import { disciplineOf, gradedTrades, isAPlusSnapshot, ruleStats, sectionRate, SLUG_OF_TEMPLATE } from "./next-models-data";

export const LAB_MODELS_PATH = "/lab/models";
export const LAB_TAGS_PATH = "/lab/settings/tags";

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 600));
const saved = async () => {
  await settle();
  return { ok: true as const, revs: {} };
};

export const LAB_BACKEND: ModelsBackend = {
  basePath: LAB_MODELS_PATH,
  tagsPath: LAB_TAGS_PATH,
  local: true,
  saveModelOps: saved,
  saveTagOps: saved,
  create: async () => ({ ok: false, message: "The lab creates models in memory." }),
  setArchived: saved,
  reorder: async () => ({ ok: true, revs: {} }),
  remove: async () => ({ ok: true, revs: {} }),
  setAutoCheck: async () => ({ ok: true, revs: {} }),
};

const SETUPS = SETUP_TEMPLATES.map((s) => ({ key: s.key, label: s.label, description: s.description, models: s.models }));

function seeded(withModels: boolean): ModelsInit {
  return {
    templates: MODEL_TEMPLATES,
    setups: SETUPS,
    entries: withModels ? MODEL_TEMPLATES.map((t) => ({ model: withSampleAuto(t, t.key), slug: SLUG_OF_TEMPLATE[t.key], templateKey: t.key })) : [],
    library: TAG_LIBRARY_TEMPLATE,
    revs: {},
  };
}

/** A fresh lab store (the tests use one each). */
export const newLabModelsStore = () => createModelsStore(seeded(true), LAB_BACKEND);

let session: StoreApi<ModelsState> | null = null;
/** The lab's store for this browser session: the three template models and the tag template. */
export function labModelsStore(): StoreApi<ModelsState> {
  return (session ??= newLabModelsStore());
}
/** A new user's first visit: no models yet. (The lab keeps the tag template, so a template model finds its tags.) */
export const emptyLabModelsStore = () => createModelsStore(seeded(false), LAB_BACKEND);

/** The fixture figures belong to the three original template models, not to copies of them. */
const own = (e: ModelEntry): ModelTemplateKey | null => (e.templateKey && e.model.id === e.templateKey ? (e.templateKey as ModelTemplateKey) : null);

export const LAB_FIGURES: ModelFigures = {
  sampleNote: "Figures: fixture month sample",
  model(e) {
    const key = own(e);
    return key ? { stats: modelStats(SLUG_OF_TEMPLATE[key]), discipline: disciplineOf(key) } : null;
  },
  rules: (e) => ruleStats(own(e)),
  section: (e, groupId) => sectionRate(own(e), groupId),
  trades: (e) =>
    gradedTrades(own(e)).map(({ trade, snapshot }) => ({
      key: trade.openedAt,
      day: trade.day,
      href: `/lab/trade/${trade.day.toLowerCase().replace(" ", "-")}`,
      pair: trade.pair,
      direction: trade.direction,
      r: trade.r,
      passed: snapshot.score.passed,
      total: snapshot.score.total,
      verdict: snapshot.verdict,
      aPlus: isAPlusSnapshot(snapshot),
    })),
  missed: () => [],
};
