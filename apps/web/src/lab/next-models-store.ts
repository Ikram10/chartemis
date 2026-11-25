"use client";

/**
 * 3R-i-b lab store: the user's models and tag library in memory (fixtures only; nothing is saved).
 * Every model edit goes through core `applyOp`, and Undo replays core `invertOp`, so the lab
 * behaves exactly as 3R-i-c will on the database. Autosave is simulated: "Saving…" then "Saved".
 */
import {
  applyOp,
  invertOp,
  MODEL_TEMPLATES,
  modelTemplate,
  TAG_LIBRARY_TEMPLATE,
  type LibraryCategory,
  type LibraryTag,
  type ModelOp,
  type ModelTemplate,
  type ModelTemplateKey,
  type TagLibrary,
  type TradingModel,
} from "@chartemis/core";
import { create } from "zustand";

export type SaveStatus = "saved" | "saving" | "failed" | "conflict";

export interface LabModel {
  readonly model: TradingModel;
  /** The template it was created from, if any: its rules carry `src`, and fixture trades grade against it. */
  readonly templateKey: ModelTemplateKey | null;
}

interface Store {
  /** The templates a user can start from (3R-i-c passes these from the server). */
  readonly templates: readonly ModelTemplate[];
  readonly models: readonly LabModel[];
  readonly library: TagLibrary;
  readonly undo: Readonly<Record<string, readonly ModelOp[]>>;
  /** What each undo entry undoes, in words, for the Undo button and the announcement. */
  readonly undoLabels: Readonly<Record<string, readonly string[]>>;
  readonly status: Readonly<Record<string, SaveStatus>>;
  /** The last thing that happened, for the live status line. */
  readonly announcement: string;
  edit: (modelId: string, op: ModelOp, announcement?: string) => void;
  undoLast: (modelId: string) => void;
  /** Removes a rule that was just added and never filled in, with its Undo entry (no archive left behind). */
  discardNewRule: (modelId: string, ruleId: string) => void;
  setStatus: (modelId: string, status: SaveStatus) => void;
  addModel: (from: { kind: "blank" } | { kind: "template"; key: ModelTemplateKey } | { kind: "duplicate"; id: string }) => string;
  setArchived: (modelId: string, archived: boolean) => void;
  reorder: (ids: readonly string[]) => void;
  editCategory: (id: string, fields: Partial<Pick<LibraryCategory, "label" | "pickOne" | "required" | "models" | "noModel">>) => void;
  editTag: (id: string, fields: Partial<Pick<LibraryTag, "value" | "description" | "archived" | "models" | "noModel">>) => void;
  addTag: (categoryId: string, value: string) => string;
  addCategory: (label: string) => string;
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();

/** A model id that isn't taken yet: "slq", then "slq-2", "slq-3"… */
function freeId(base: string, models: readonly LabModel[]): string {
  const taken = new Set(models.map((m) => m.model.id));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** Copying a template also brings its tag scopes to the new model (3R-i-c does the same in SQL). */
function scopeTo(library: TagLibrary, fromKey: string, toId: string): TagLibrary {
  const widen = <T extends { models: readonly string[] }>(x: T): T => (x.models.includes(fromKey) && !x.models.includes(toId) ? { ...x, models: [...x.models, toId] } : x);
  return library.map((c) => ({ ...widen(c), tags: c.tags.map(widen) }));
}

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `id-${Math.random().toString(36).slice(2)}`);

export const useLabModels = create<Store>((set, get) => {
  const settle = (modelId: string) => {
    clearTimeout(timers.get(modelId));
    set((s) => ({ status: { ...s.status, [modelId]: "saving" } }));
    timers.set(
      modelId,
      setTimeout(() => set((s) => (s.status[modelId] === "saving" ? { status: { ...s.status, [modelId]: "saved" } } : s)), 600),
    );
  };
  return {
    templates: MODEL_TEMPLATES,
    models: MODEL_TEMPLATES.map((t) => ({ model: t, templateKey: t.key })),
    library: TAG_LIBRARY_TEMPLATE,
    undo: {},
    undoLabels: {},
    status: {},
    announcement: "",
    edit: (modelId, op, announcement) => {
      const current = get().models.find((m) => m.model.id === modelId);
      if (!current) return;
      const inverse = invertOp(current.model, op);
      const next = applyOp(current.model, op);
      set((s) => ({
        models: s.models.map((m) => (m.model.id === modelId ? { ...m, model: next } : m)),
        undo: { ...s.undo, [modelId]: [...(s.undo[modelId] ?? []), inverse].slice(-100) },
        undoLabels: { ...s.undoLabels, [modelId]: [...(s.undoLabels[modelId] ?? []), announcement ?? "the last change"].slice(-100) },
        announcement: announcement ?? s.announcement,
      }));
      if (get().status[modelId] !== "failed" && get().status[modelId] !== "conflict") settle(modelId);
    },
    undoLast: (modelId) => {
      const stack = get().undo[modelId] ?? [];
      const labels = get().undoLabels[modelId] ?? [];
      const op = stack[stack.length - 1];
      if (!op) return;
      set((s) => ({
        models: s.models.map((m) => (m.model.id === modelId ? { ...m, model: applyOp(m.model, op) } : m)),
        undo: { ...s.undo, [modelId]: stack.slice(0, -1) },
        undoLabels: { ...s.undoLabels, [modelId]: labels.slice(0, -1) },
        announcement: `Undone: ${labels[labels.length - 1] ?? "the last change"}`,
      }));
      settle(modelId);
    },
    discardNewRule: (modelId, ruleId) => {
      const stack = get().undo[modelId] ?? [];
      const last = stack[stack.length - 1];
      set((s) => ({
        models: s.models.map((m) =>
          m.model.id === modelId ? { ...m, model: { ...m.model, groups: m.model.groups.map((g) => ({ ...g, rules: g.rules.filter((r) => r.id !== ruleId) })) } } : m,
        ),
        // The create's own Undo entry ("archive it") goes too, so nothing is left behind.
        ...(last && last.op === "rule.archive" && last.id === ruleId
          ? { undo: { ...s.undo, [modelId]: stack.slice(0, -1) }, undoLabels: { ...s.undoLabels, [modelId]: (s.undoLabels[modelId] ?? []).slice(0, -1) } }
          : {}),
        announcement: "Empty rule removed.",
      }));
    },
    setStatus: (modelId, status) => set((s) => ({ status: { ...s.status, [modelId]: status } })),
    addModel: (from) => {
      const { models, library } = get();
      let model: TradingModel;
      let templateKey: ModelTemplateKey | null = null;
      let nextLibrary = library;
      if (from.kind === "template") {
        const t = modelTemplate(from.key);
        const id = freeId(t.key, models);
        model = { ...t, id, name: models.some((m) => m.model.name === t.name) ? `${t.name} (copy)` : t.name };
        templateKey = t.key;
        if (id !== t.key) nextLibrary = scopeTo(library, t.key, id);
      } else if (from.kind === "duplicate") {
        const source = models.find((m) => m.model.id === from.id)!;
        const id = freeId(`${source.model.id}-copy`, models);
        model = { ...source.model, id, name: `${source.model.name} (copy)`, archived: false };
        templateKey = source.templateKey;
        nextLibrary = scopeTo(library, source.model.id, id);
      } else {
        const id = freeId("new-model", models);
        model = {
          id,
          name: "New model",
          description: "",
          passMark: null,
          minR: null,
          archived: false,
          groups: [{ id: uid(), title: "Rules", graded: false, archived: false, rules: [] }],
        };
      }
      set({ models: [...models, { model, templateKey }], library: nextLibrary, announcement: `${model.name} added.` });
      return model.id;
    },
    setArchived: (modelId, archived) =>
      set((s) => ({
        models: s.models.map((m) => (m.model.id === modelId ? { ...m, model: { ...m.model, archived } } : m)),
        announcement: `${s.models.find((m) => m.model.id === modelId)?.model.name} ${archived ? "archived" : "restored"}.`,
      })),
    reorder: (ids) =>
      set((s) => {
        const byId = new Map(s.models.map((m) => [m.model.id, m]));
        const moved = ids.map((id) => byId.get(id)!).filter(Boolean);
        const rest = s.models.filter((m) => !ids.includes(m.model.id));
        return { models: [...moved, ...rest] };
      }),
    editCategory: (id, fields) => set((s) => ({ library: s.library.map((c) => (c.id === id ? { ...c, ...fields } : c)) })),
    editTag: (id, fields) =>
      set((s) => ({ library: s.library.map((c) => ({ ...c, tags: c.tags.map((t) => (t.id === id ? { ...t, ...fields } : t)) })) })),
    addTag: (categoryId, value) => {
      const id = uid();
      set((s) => ({
        library: s.library.map((c) =>
          c.id === categoryId ? { ...c, tags: [...c.tags, { id, value, models: [], noModel: c.noModel, archived: false }] } : c,
        ),
      }));
      return id;
    },
    addCategory: (label) => {
      const id = uid();
      set((s) => ({
        library: [...s.library, { id, label, kind: "custom", pickOne: false, required: false, models: [], noModel: true, archived: false, tags: [] }],
      }));
      return id;
    },
  };
});

/** Active rules in active models that add this Mistakes tag (Ikram's note: warn before archiving it). */
export function rulesLinkedTo(models: readonly LabModel[], tagId: string) {
  return models
    .filter((m) => !m.model.archived)
    .flatMap((m) =>
      m.model.groups
        .filter((g) => !g.archived)
        .flatMap((g) => g.rules.filter((r) => !r.archived && r.mistakeTagId === tagId).map((r) => ({ model: m.model.name, group: g.title, rule: r.text }))),
    );
}
