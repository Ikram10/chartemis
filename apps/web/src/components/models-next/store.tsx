"use client";

/**
 * The Models and tag library state, shared by the lab and the real app (3R-i-c). Every edit is a
 * core op: it is applied here at once, kept with its inverse for Undo, and queued to the backend,
 * which saves it (the app: server actions over migration 0015) or pretends to (the lab).
 *
 * The queue sends one batch at a time per scope (a model, or "tags"). Each op that changes an
 * existing row names the rev it last saw; a stale rev comes back as a conflict ("changed in
 * another tab"), and a failure keeps the batch for Retry. Model-level actions (create, archive,
 * reorder, delete) go straight to the backend.
 */
import {
  applyOp,
  AUTO_CHECK_LABELS,
  applyTagOp,
  invertOp,
  invertTagOp,
  modelProblems,
  tagLibraryProblems,
  type AutoCheck,
  type LibraryCategory,
  type LibraryTag,
  type ModelOp,
  type ModelTemplate,
  type ModelTemplateKey,
  type SetupKey,
  type TagLibrary,
  type TagOp,
  type TradingModel,
  type Verdict,
} from "@chartemis/core";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createStore, useStore, type StoreApi } from "zustand";
import type { Amount } from "@/lib/view-mode";

export type SaveStatus = "saved" | "saving" | "failed" | "conflict";

export interface ModelEntry {
  readonly model: TradingModel;
  /** The model's address, kept across renames. */
  readonly slug: string;
  /** The template it was created from, if any (its icon; in the lab, its fixture figures). */
  readonly templateKey: string | null;
}

export interface SetupOption {
  readonly key: SetupKey;
  readonly label: string;
  readonly description: string;
  readonly models: readonly string[];
}

/** An op as sent: the rev of the row it changes (none on a create or a model-wide op's model). */
export type WireModelOp = ModelOp & { readonly rev?: number };
export type WireTagOp = TagOp & { readonly rev?: number };

export type SaveResult = { readonly ok: true; readonly revs: Readonly<Record<string, number>> } | { readonly ok: false; readonly conflict: boolean; readonly message: string };
export type CreateFrom =
  | { readonly kind: "blank" }
  | { readonly kind: "template"; readonly key: ModelTemplateKey }
  | { readonly kind: "duplicate"; readonly id: string }
  | { readonly kind: "setup"; readonly key: SetupKey };
export type CreateResult = { readonly ok: true; readonly slug: string } | { readonly ok: false; readonly message: string };

export interface ModelsBackend {
  /** "/models" in the app, "/lab/models" in the lab. */
  readonly basePath: string;
  readonly tagsPath: string;
  /** True in the lab: creates happen in memory and nothing is sent anywhere. */
  readonly local: boolean;
  saveModelOps(modelId: string, ops: readonly WireModelOp[]): Promise<SaveResult>;
  saveTagOps(ops: readonly WireTagOp[]): Promise<SaveResult>;
  create(id: string, from: CreateFrom): Promise<CreateResult>;
  setArchived(id: string, archived: boolean, rev: number): Promise<SaveResult>;
  reorder(ids: readonly string[]): Promise<SaveResult>;
  remove(id: string): Promise<SaveResult>;
  /** V1.1 P1-10 (0028): one rule's auto-check; one field, outside the ops and their revs. */
  setAutoCheck(ruleId: string, autoCheck: AutoCheck | null): Promise<SaveResult>;
}

/** Figures for the screens. The app has no trades yet, so every figure is empty ("—"). */
export interface ModelFigures {
  /** Shown beside figures that come from the lab's fixture month; null in the app. */
  readonly sampleNote: string | null;
  /** Show figures in R (and pips) only: money and % need the accounts' currency (the app's Models, 4C-ii). */
  readonly rOnly?: boolean;
  model(entry: ModelEntry): { readonly stats: FigureStats; readonly discipline: { readonly score: number | null; readonly graded: number } } | null;
  rules(entry: ModelEntry): ReadonlyMap<string, RuleFigure>;
  section(entry: ModelEntry, groupId: string): { readonly passed: number; readonly decided: number };
  trades(entry: ModelEntry): readonly TradeFigure[];
  missed(entry: ModelEntry): readonly MissedTradeFigure[];
}
export interface FigureStats {
  readonly trades: number;
  readonly net: Amount;
  readonly winRatePct: number | null;
  readonly profitFactor: number | null;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
}
export interface RuleFigure {
  /** Graded trades the rule was decided on (kept + missed). */
  readonly applied: number;
  readonly kept: number;
  readonly missed: number;
  readonly keptAvgR: number | null;
  readonly missedAvgR: number | null;
  /** Rule cost (feature-parity "Rule cost"): (missed average − kept average) × misses, in R. */
  readonly costR: number | null;
  /** The rule's text as last graded, for one no longer in the model (Q-D). */
  readonly lastText?: string;
}
export interface TradeFigure {
  readonly key: string;
  readonly day: string;
  readonly href: string;
  readonly pair: string;
  readonly direction: string;
  /** Null with no R as graded: shown as a dash, never 0R. */
  readonly r: number | null;
  readonly passed: number;
  readonly total: number;
  readonly verdict: Verdict;
  readonly aPlus: boolean;
}

export interface MissedTradeFigure {
  readonly key: string;
  readonly day: string;
  readonly href: string;
  readonly pair: string;
  readonly direction: string;
  readonly entry: number | null;
  readonly stop: number | null;
  readonly target: number | null;
  readonly plannedR: number | null;
}

export const NO_FIGURES: ModelFigures = {
  sampleNote: null,
  model: () => null,
  rules: () => new Map(),
  section: () => ({ passed: 0, decided: 0 }),
  trades: () => [],
  missed: () => [],
};

/** Where Undo and the save status live: one per model, plus the tag library. */
export const TAGS_SCOPE = "tags";

interface UndoEntry {
  readonly op: ModelOp | TagOp;
  /** A second op undone with the first, as one step (a rule replaced: restore the old, archive the new). */
  readonly then?: ModelOp;
  readonly label: string;
}

export interface ModelsState {
  readonly templates: readonly ModelTemplate[];
  readonly setups: readonly SetupOption[];
  readonly entries: readonly ModelEntry[];
  readonly library: TagLibrary;
  readonly revs: Readonly<Record<string, number>>;
  readonly undo: Readonly<Record<string, readonly UndoEntry[]>>;
  readonly status: Readonly<Record<string, SaveStatus>>;
  /** Why the last save of a scope failed, in plain words. */
  readonly problem: Readonly<Record<string, string>>;
  /** The last thing that happened, for the live status line. */
  readonly announcement: string;
  /** Why the last edit of a scope was not made (it would be refused), shown beside the status; cleared by the next edit. */
  readonly notice: Readonly<Record<string, string>>;
  edit(modelId: string, op: ModelOp, label?: string): void;
  /**
   * A rule's wording now names another trading condition (Q177 reopened by the Codex trader review,
   * Ikram 12 Dec 2026): the rule is replaced by a new one in its place (new id, same kind, scope, tag and
   * auto-check) and the old one is archived, so its grades keep their history under its last wording
   * (Q-D) and backtests start a new rule set (`rule_hash` covers rule ids). One Undo puts it back.
   */
  replaceRule(modelId: string, ruleId: string, text: string): void;
  editTags(op: TagOp, label?: string): void;
  undoLast(scope: string): void;
  /** Drops a rule that was just added and never filled in, with its Undo entry. */
  discardNewRule(modelId: string, ruleId: string): void;
  retry(scope: string): void;
  setStatus(scope: string, status: SaveStatus): void;
  addModel(from: CreateFrom): Promise<CreateResult>;
  setArchived(modelId: string, archived: boolean): void;
  setAutoCheck(modelId: string, ruleId: string, autoCheck: AutoCheck | null): void;
  reorder(ids: readonly string[]): void;
  removeModel(modelId: string): Promise<SaveResult>;
  /** Resolves true once every scope still saving has saved, false if one failed or `ms` passed first. */
  waitForSaves(ms: number): Promise<boolean>;
}

export interface ModelsInit {
  readonly templates: readonly ModelTemplate[];
  readonly setups: readonly SetupOption[];
  readonly entries: readonly ModelEntry[];
  readonly library: TagLibrary;
  readonly revs: Readonly<Record<string, number>>;
}

/** A v4 uuid; plain http has no `randomUUID`, so it is built from random bytes there (the server takes uuids only). */
export function uid(): string {
  const c: Crypto = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Fields set to undefined (removed) travel as null, which JSON keeps. */
function wireFields<T extends object>(fields: T): T {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v === undefined ? null : v])) as T;
}

function wireModelOp(op: ModelOp): ModelOp {
  if (op.op === "model.update" || op.op === "group.update" || op.op === "rule.update") return { ...op, fields: wireFields(op.fields) } as ModelOp;
  if (op.op === "rule.create") return { ...op, rule: wireFields({ detail: undefined, ...op.rule }) };
  return op;
}

function wireTagOp(op: TagOp): TagOp {
  if (op.op === "category.update" || op.op === "tag.update") return { ...op, fields: wireFields(op.fields) } as TagOp;
  return op;
}

/** The row an op changes, for its rev; null for a create. */
function modelTarget(modelId: string, op: ModelOp): string | null {
  if (op.op === "model.update") return modelId;
  if (op.op === "group.create" || op.op === "rule.create") return null;
  return op.id;
}
const tagTarget = (op: TagOp): string | null => (op.op === "category.create" || op.op === "tag.create" ? null : op.id);
const createdId = (op: ModelOp | TagOp): string | null =>
  op.op === "group.create" || op.op === "rule.create" || op.op === "category.create" || op.op === "tag.create" ? op.id : null;

/** A template copy brings the template's tag scopes to the new model (as 0015 does in SQL). */
function scopeTo(library: TagLibrary, fromKey: string, toId: string): TagLibrary {
  const widen = <T extends { models: readonly string[] }>(x: T): T => (x.models.includes(fromKey) && !x.models.includes(toId) ? { ...x, models: [...x.models, toId] } : x);
  return library.map((c) => ({ ...widen(c), tags: c.tags.map(widen) }));
}

function freeSlug(base: string, entries: readonly ModelEntry[]): string {
  const taken = new Set(entries.flatMap((e) => [e.slug, e.model.id]));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

function freeName(base: string, entries: readonly ModelEntry[]): string {
  const taken = new Set(entries.filter((e) => !e.model.archived).map((e) => e.model.name.trim().toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base} (${n})`.toLowerCase())) return `${base} (${n})`;
}

/** As 0015's models_free_slug: "new" and "empty" are page addresses, so a model never takes them. */
function slugify(name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/, "");
  if (!base) return "model";
  return base === "new" || base === "empty" ? `${base}-model` : base;
}

export function createModelsStore(init: ModelsInit, backend: ModelsBackend): StoreApi<ModelsState> {
  /** `inflight`: how many ops at the head of `ops` are on their way now; `idle`: waiting for an empty queue. */
  type Pending = { ops: (ModelOp | TagOp)[]; sending: boolean; inflight: number; idle: ((empty: boolean) => void)[] };
  const queues = new Map<string, Pending>();
  // The create/archive pair (and its inverse) must travel in one database transaction.
  const pairEnds = new WeakSet<ModelOp | TagOp>();
  const queueOf = (scope: string) => {
    let q = queues.get(scope);
    if (!q) queues.set(scope, (q = { ops: [], sending: false, inflight: 0, idle: [] }));
    return q;
  };
  const settle = (q: Pending, empty: boolean) => q.idle.splice(0).forEach((resolve) => resolve(empty));

  return createStore<ModelsState>((set, get) => {
    const flush = async (scope: string) => {
      const q = queueOf(scope);
      if (q.sending || q.ops.length === 0) return;
      if (get().status[scope] === "conflict") return;
      q.sending = true;
      // At most 200 ops per call (lib/models/ops-input MAX_OPS); the rest follow in the next batch.
      const batch = q.ops.slice(0, q.ops[200] && pairEnds.has(q.ops[200]) ? 199 : 200);
      q.inflight = batch.length;
      // Each op names the rev it expects; ops on the same row in one batch count up from the last one known.
      const seen: Record<string, number> = { ...get().revs };
      const wire = batch.map((op) => {
        const target = scope === TAGS_SCOPE ? tagTarget(op as TagOp) : modelTarget(scope, op as ModelOp);
        const created = createdId(op);
        if (created) seen[created] ??= 1;
        if (!target) return scope === TAGS_SCOPE ? wireTagOp(op as TagOp) : wireModelOp(op as ModelOp);
        const rev = seen[target] ?? 1;
        seen[target] = rev + 1;
        return { ...(scope === TAGS_SCOPE ? wireTagOp(op as TagOp) : wireModelOp(op as ModelOp)), rev };
      });
      set((s) => ({ status: { ...s.status, [scope]: "saving" } }));
      let result: SaveResult;
      try {
        result = scope === TAGS_SCOPE ? await backend.saveTagOps(wire as WireTagOp[]) : await backend.saveModelOps(scope, wire as WireModelOp[]);
      } catch {
        result = { ok: false, conflict: false, message: "That didn't save. Check your connection and try again." };
      }
      q.sending = false;
      q.inflight = 0;
      if (result.ok) {
        q.ops.splice(0, batch.length);
        const revs = result.revs;
        set((s) => ({ revs: { ...s.revs, ...revs }, status: { ...s.status, [scope]: q.ops.length ? "saving" : "saved" } }));
        if (q.ops.length) void flush(scope);
        else settle(q, true);
      } else {
        // A conflict or a refusal won't save as it is: the page must be reloaded. Anything else can be retried.
        const failed = result;
        set((s) => ({ status: { ...s.status, [scope]: failed.conflict ? "conflict" : "failed" }, problem: { ...s.problem, [scope]: failed.message } }));
        settle(q, false);
      }
    };

    /** Resolves true once everything queued for the scope is saved, false if a save failed first. */
    const idle = (scope: string): Promise<boolean> => {
      const q = queueOf(scope);
      const status = get().status[scope];
      if (status === "failed" || status === "conflict") return Promise.resolve(false);
      if (!q.sending && q.ops.length === 0) return Promise.resolve(true);
      return new Promise((resolve) => q.idle.push(resolve));
    };

    const enqueue = (scope: string, op: ModelOp | TagOp, then?: ModelOp) => {
      const q = queueOf(scope);
      q.ops.push(op);
      if (then) {
        pairEnds.add(then);
        q.ops.push(then);
      }
      const status = get().status[scope];
      if (status === "failed" || status === "conflict") return;
      void flush(scope);
    };

    // A new rule is sent once it has text (0015 and ops-input refuse an empty one). Until then its
    // create waits here and edits to it fold in; archiving it parks it, restoring brings it back.
    type RuleCreate = Extract<ModelOp, { op: "rule.create" }>;
    const held = new Map<string, RuleCreate>();
    const parked = new Map<string, RuleCreate>();
    const route = (modelId: string, op: ModelOp) => {
      if (op.op === "rule.create" && !op.rule.text.trim()) {
        held.set(op.id, op);
        return;
      }
      const id = "id" in op ? op.id : null;
      const h = id ? held.get(id) : undefined;
      if (id && h) {
        if (op.op === "rule.update") {
          const merged: RuleCreate = { ...h, rule: { ...h.rule, ...op.fields } as RuleCreate["rule"] };
          if (merged.rule.text.trim()) {
            held.delete(id);
            enqueue(modelId, merged);
          } else held.set(id, merged);
        } else if (op.op === "rule.move") held.set(id, { ...h, groupId: op.groupId, beforeId: op.beforeId });
        else if (op.op === "rule.archive") {
          held.delete(id);
          parked.set(id, h);
        }
        return;
      }
      const pk = id ? parked.get(id) : undefined;
      if (id && pk) {
        if (op.op === "rule.restore") {
          parked.delete(id);
          held.set(id, pk);
        }
        return;
      }
      enqueue(modelId, op);
    };

    /** The first problem `after` has that `before` didn't (an empty new rule is fine: it waits). */
    const newProblem = (before: string[], after: string[]) => after.find((x) => !before.includes(x) && !x.endsWith(" is empty."));
    const refuse = (scope: string, message: string) => set((s) => ({ notice: { ...s.notice, [scope]: message }, announcement: message }));
    const clearNotice = (scope: string) => {
      if (get().notice[scope]) set((s) => ({ notice: { ...s.notice, [scope]: "" } }));
    };

    const pushUndo = (scope: string, entry: UndoEntry) =>
      set((s) => ({ undo: { ...s.undo, [scope]: [...(s.undo[scope] ?? []), entry].slice(-100) } }));

    return {
      templates: init.templates,
      setups: init.setups,
      entries: init.entries,
      library: init.library,
      revs: init.revs,
      undo: {},
      status: {},
      problem: {},
      announcement: "",
      notice: {},

      edit(modelId, op, label) {
        const current = get().entries.find((e) => e.model.id === modelId);
        if (!current) return;
        // Edits the database would refuse are not made, so the queue never stops on them.
        if (current.model.archived) return refuse(modelId, "This model is archived. Restore it to edit it.");
        if (get().status[modelId] === "conflict") return refuse(modelId, "This model changed elsewhere. Reload to see what's saved, then edit again.");
        const inverse = invertOp(current.model, op);
        const next = applyOp(current.model, op);
        const name = next.name.trim().toLowerCase();
        if (op.op === "model.update" && "name" in op.fields && get().entries.some((e) => e.model.id !== modelId && !e.model.archived && e.model.name.trim().toLowerCase() === name))
          return refuse(modelId, `Another model is called "${next.name.trim()}". Pick another name.`);
        const library = get().library;
        const problem = newProblem(modelProblems(current.model, library), modelProblems(next, library));
        if (problem) return refuse(modelId, problem);
        clearNotice(modelId);
        set((s) => ({
          entries: s.entries.map((e) => (e.model.id === modelId ? { ...e, model: next } : e)),
          announcement: label ?? s.announcement,
        }));
        pushUndo(modelId, { op: inverse, label: label ?? "the last change" });
        route(modelId, op);
      },

      replaceRule(modelId, ruleId, text) {
        const model = get().entries.find((e) => e.model.id === modelId)?.model;
        const found = model?.groups.flatMap((g) => g.rules.map((r) => ({ g, r }))).find((x) => x.r.id === ruleId);
        if (!model || !found || found.r.archived) return;
        const { g, r } = found;
        const id = uid();
        const label = `Replaced "${r.text}" with a new rule`;
        if (model.archived) return refuse(modelId, "This model is archived. Restore it to edit it.");
        if (get().status[modelId] === "conflict") return refuse(modelId, "This model changed elsewhere. Reload to see what's saved, then edit again.");
        if (!text.trim() || held.has(ruleId)) return;
        const create: RuleCreate = { op: "rule.create", id, groupId: g.id, beforeId: r.id, rule: { text, detail: r.detail, kind: r.kind, appliesTo: r.appliesTo, mistakeTagId: r.mistakeTagId } };
        const archive: ModelOp = { op: "rule.archive", id: ruleId };
        const next = applyOp(applyOp(model, create), archive);
        const library = get().library;
        const problem = newProblem(modelProblems(model, library), modelProblems(next, library));
        if (problem) return refuse(modelId, problem);
        clearNotice(modelId);
        set((s) => ({ entries: s.entries.map((e) => e.model.id === modelId ? { ...e, model: next } : e) }));
        pushUndo(modelId, { op: invertOp(model, archive), then: invertOp(model, create), label });
        enqueue(modelId, create, archive);
        if (r.autoCheck) get().setAutoCheck(modelId, id, r.autoCheck);
        set({ announcement: `Saved as a new rule: "${text}". The old wording keeps its history.` });
      },

      editTags(op, label) {
        const before = get().library;
        if (get().status[TAGS_SCOPE] === "conflict") return refuse(TAGS_SCOPE, "Your tags changed elsewhere. Reload to see what's saved, then edit again.");
        const after = applyTagOp(before, op);
        const tagProblem = newProblem(tagLibraryProblems(before), tagLibraryProblems(after));
        if (tagProblem) return refuse(TAGS_SCOPE, tagProblem);
        // A rule that adds a Mistakes tag needs the tag to apply to its model (0015 refuses narrowing it).
        for (const e of get().entries) {
          if (e.model.archived) continue;
          const scope = newProblem(modelProblems(e.model, before), modelProblems(e.model, after));
          if (scope) return refuse(TAGS_SCOPE, `${e.model.name}: ${scope}`);
        }
        clearNotice(TAGS_SCOPE);
        const inverse = invertTagOp(before, op);
        set((s) => ({ library: after, announcement: label ?? s.announcement }));
        pushUndo(TAGS_SCOPE, { op: inverse, label: label ?? "the last change" });
        enqueue(TAGS_SCOPE, op);
      },

      undoLast(scope) {
        const stack = get().undo[scope] ?? [];
        const last = stack[stack.length - 1];
        if (!last) return;
        if (scope === TAGS_SCOPE) set((s) => ({ library: applyTagOp(s.library, last.op as TagOp) }));
        else {
          const ops = [last.op as ModelOp, ...(last.then ? [last.then] : [])];
          set((s) => ({ entries: s.entries.map((e) => (e.model.id === scope ? { ...e, model: ops.reduce(applyOp, e.model) } : e)) }));
        }
        set((s) => ({ undo: { ...s.undo, [scope]: stack.slice(0, -1) }, announcement: `Undone: ${last.label}` }));
        if (scope === TAGS_SCOPE) enqueue(scope, last.op);
        else if (last.then) enqueue(scope, last.op, last.then);
        else route(scope, last.op as ModelOp);
      },

      discardNewRule(modelId, ruleId) {
        const wasHeld = held.delete(ruleId) || parked.delete(ruleId);
        const q = queueOf(modelId);
        const waiting = q.ops.findIndex((op) => op.op === "rule.create" && op.id === ruleId);
        const stack = get().undo[modelId] ?? [];
        const last = stack[stack.length - 1];
        const dropUndo = last && last.op.op === "rule.archive" && (last.op as { id: string }).id === ruleId;
        set((s) => ({
          entries: s.entries.map((e) =>
            e.model.id === modelId ? { ...e, model: { ...e.model, groups: e.model.groups.map((g) => ({ ...g, rules: g.rules.filter((r) => r.id !== ruleId) })) } } : e,
          ),
          ...(dropUndo ? { undo: { ...s.undo, [modelId]: stack.slice(0, -1) } } : {}),
          announcement: "Empty rule removed.",
        }));
        // Not sent yet: forget it. Already saved: archive it, so nothing empty is left behind.
        if (wasHeld) return;
        if (waiting >= q.inflight) q.ops.splice(waiting, 1);
        else if (!backend.local) enqueue(modelId, { op: "rule.archive", id: ruleId });
      },

      waitForSaves(ms) {
        const scopes = Object.entries(get().status).filter(([, st]) => st === "saving").map(([scope]) => scope);
        const all = Promise.all(scopes.map(idle)).then((done) => done.every(Boolean));
        return Promise.race([all, new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms))]);
      },

      retry(scope) {
        set((s) => ({ status: { ...s.status, [scope]: queueOf(scope).ops.length ? "saving" : "saved" } }));
        void flush(scope);
      },

      setStatus(scope, status) {
        set((s) => ({ status: { ...s.status, [scope]: status } }));
      },

      async addModel(from) {
        const { entries, library, templates } = get();
        if (!backend.local) {
          const result = await backend.create(uid(), from);
          if (!result.ok) set({ announcement: result.message });
          return result;
        }
        // The lab: the same outcome as 0015, in memory.
        let model: TradingModel;
        let templateKey: string | null = null;
        let nextLibrary = library;
        let slug: string;
        if (from.kind === "template" || from.kind === "setup") {
          const keys = from.kind === "template" ? [from.key] : (get().setups.find((s) => s.key === from.key)?.models ?? []);
          let first: string | null = null;
          for (const key of keys) {
            const t = templates.find((x) => x.key === key)!;
            const current = get().entries;
            // A setup adds only what you don't already have (0015 apply_setup).
            const have = from.kind === "setup" ? current.find((e) => e.templateKey === key && !e.model.archived) : undefined;
            if (have) {
              first ??= have.slug;
              continue;
            }
            const id = freeSlug(t.key, current);
            const name = freeName(t.name, current);
            slug = freeSlug(slugify(name), current);
            model = { ...t, id, name };
            if (id !== t.key) nextLibrary = scopeTo(nextLibrary, t.key, id);
            set((s) => ({ entries: [...s.entries, { model, slug, templateKey: t.key }], library: nextLibrary }));
            first ??= slug;
          }
          set({ announcement: from.kind === "setup" ? "Setup added." : `${templates.find((t) => t.key === keys[0])?.name} added.` });
          return first ? { ok: true, slug: first } : { ok: false, message: "No such setup." };
        }
        if (from.kind === "duplicate") {
          const source = entries.find((e) => e.model.id === from.id);
          if (!source) return { ok: false, message: "That model is gone." };
          const name = freeName(`${source.model.name} (copy)`, entries);
          slug = freeSlug(slugify(name), entries);
          const id = slug;
          model = { ...source.model, id, name, archived: false };
          templateKey = source.templateKey;
          nextLibrary = scopeTo(library, source.model.id, id);
        } else {
          const name = freeName("New model", entries);
          slug = freeSlug(slugify(name), entries);
          model = { id: slug, name, description: "", passMark: null, minR: null, archived: false, groups: [{ id: uid(), title: "Rules", graded: false, archived: false, rules: [] }] };
        }
        set({ entries: [...entries, { model, slug, templateKey }], library: nextLibrary, announcement: `${model.name} added.` });
        return { ok: true, slug };
      },

      setArchived(modelId, archived) {
        const entry = get().entries.find((e) => e.model.id === modelId);
        if (!entry) return;
        set((s) => ({
          entries: s.entries.map((e) => (e.model.id === modelId ? { ...e, model: { ...e.model, archived } } : e)),
          announcement: `${entry.model.name} ${archived ? "archived" : "restored"}.`,
        }));
        const undo = (message: string) =>
          set((s) => ({ entries: s.entries.map((e) => (e.model.id === modelId ? { ...e, model: { ...e.model, archived: !archived } } : e)), announcement: message }));
        // After the model's own edits are saved, so its rev is the latest and no edit lands on an archived model.
        void idle(modelId).then(async (saved) => {
          if (!saved) return undo(`${entry.model.name} wasn't ${archived ? "archived" : "restored"}: its last change didn't save. Reload the page.`);
          const result = await backend.setArchived(modelId, archived, get().revs[modelId] ?? 1);
          if (result.ok) set((s) => ({ revs: { ...s.revs, ...result.revs } }));
          else undo(result.message);
        });
      },

      setAutoCheck(modelId, ruleId, autoCheck) {
        const entry = get().entries.find((e) => e.model.id === modelId);
        const rule = entry?.model.groups.flatMap((g) => g.rules).find((r) => r.id === ruleId);
        if (!entry || !rule) return;
        const before = rule.autoCheck ?? null;
        const put = (value: AutoCheck | null, announcement: string) =>
          set((s) => ({
            entries: s.entries.map((e) =>
              e.model.id !== modelId
                ? e
                : { ...e, model: { ...e.model, groups: e.model.groups.map((g) => ({ ...g, rules: g.rules.map((r) => (r.id === ruleId ? { ...r, autoCheck: value } : r)) })) } },
            ),
            announcement,
          }));
        put(autoCheck, autoCheck ? `Checked for you: ${AUTO_CHECK_LABELS[autoCheck].toLowerCase()}.` : "Checked by hand.");
        // After the rule's own edits are saved, so a rule created a moment ago exists on the server.
        void idle(modelId).then(async (saved) => {
          if (!saved) return put(before, "The auto-check wasn't saved: the rule's last change didn't save. Reload the page.");
          const result = await backend.setAutoCheck(ruleId, autoCheck);
          if (!result.ok) put(before, result.message);
        });
      },

      reorder(ids) {
        const before = get().entries;
        const byId = new Map(before.map((e) => [e.model.id, e]));
        const moved = ids.map((id) => byId.get(id)).filter((e): e is ModelEntry => Boolean(e));
        set({ entries: [...moved, ...before.filter((e) => !ids.includes(e.model.id))] });
        void backend.reorder(ids).then((result) => {
          if (!result.ok) set({ entries: before, announcement: result.message });
        });
      },

      async removeModel(modelId) {
        const before = get().entries;
        const result = await backend.remove(modelId);
        if (result.ok) {
          // As 0015's delete_model: the model leaves every scope; a tag or category that applied only to
          // it is archived (an empty scope would mean every model).
          const revs = { ...get().revs };
          const leave = <T extends { id: string; models: readonly string[]; archived: boolean }>(x: T, archivable: boolean): T => {
            if (!x.models.includes(modelId)) return x;
            const models = x.models.filter((m) => m !== modelId);
            if (models.length || x.archived || !archivable) return { ...x, models };
            revs[x.id] = (revs[x.id] ?? 1) + 1;
            return { ...x, models, archived: true };
          };
          const library = get().library.map((c) => ({ ...leave(c, c.kind !== "mistakes"), tags: c.tags.map((tag) => leave(tag, true)) }));
          set({ entries: before.filter((e) => e.model.id !== modelId), library, revs, announcement: `${before.find((e) => e.model.id === modelId)?.model.name} deleted.` });
        }
        else set({ announcement: result.message });
        return result;
      },
    };
  });
}

interface ContextValue {
  readonly store: StoreApi<ModelsState>;
  readonly backend: ModelsBackend;
  readonly figures: ModelFigures;
}

const ModelsContext = createContext<ContextValue | null>(null);

/**
 * Gives the Models screens their store. The lab passes one store for the whole session; the app
 * makes one per page from the data the server loaded, and ignores later props, so a background
 * refresh never resets an edit in progress.
 */
export function ModelsProvider({
  store,
  init,
  backend,
  figures = NO_FIGURES,
  children,
}: {
  store?: StoreApi<ModelsState>;
  init?: ModelsInit;
  backend: ModelsBackend;
  figures?: ModelFigures;
  children: ReactNode;
}) {
  const [value] = useState<ContextValue>(() => ({ store: store ?? createModelsStore(init!, backend), backend, figures }));
  const router = useRouter();
  // Leaving while a change is still on its way, or didn't save, is guarded: closing or reloading the
  // tab asks, and so do links to another page (each page has its own store, so its queue would go).
  // A model's own tabs share one store, so they pass. While a change is only saving, a link waits
  // for it (a few seconds) and then goes; it asks only when something didn't save.
  useEffect(() => {
    if (backend.local) return;
    const statuses = () => Object.values(value.store.getState().status);
    const unsaved = () => statuses().some((s) => s === "saving" || s === "failed" || s === "conflict");
    const page = (path: string) => path.split("/").slice(0, 3).join("/");
    const onLeave = (e: BeforeUnloadEvent) => {
      if (unsaved()) e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target === "_blank" || !unsaved()) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin === window.location.origin && page(url.pathname) === page(window.location.pathname)) return;
      e.preventDefault();
      e.stopPropagation();
      const ask = () => window.confirm("A change didn't save. Leave anyway?");
      if (statuses().some((s) => s === "failed" || s === "conflict")) {
        if (ask()) window.location.assign(url.href);
        return;
      }
      void value.store.getState().waitForSaves(4000).then((saved) => {
        if (saved || ask()) {
          if (url.origin === window.location.origin) router.push(`${url.pathname}${url.search}${url.hash}` as never);
          else window.location.assign(url.href);
        }
      });
    };
    window.addEventListener("beforeunload", onLeave);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      document.removeEventListener("click", onClick, true);
    };
  }, [backend.local, value.store, router]);
  return <ModelsContext.Provider value={value}>{children}</ModelsContext.Provider>;
}

function useCtx(): ContextValue {
  const ctx = useContext(ModelsContext);
  if (!ctx) throw new Error("Models screens need a ModelsProvider");
  return ctx;
}

export function useModels<T>(select: (s: ModelsState) => T): T {
  return useStore(useCtx().store, select);
}
export const useModelsBackend = () => useCtx().backend;
export const useFigures = () => useCtx().figures;

/** Active rules in active models that add this Mistakes tag (warn before archiving it). */
export function rulesLinkedTo(entries: readonly ModelEntry[], mistakeTagId: string) {
  return entries
    .filter((e) => !e.model.archived)
    .flatMap((e) =>
      e.model.groups
        .filter((g) => !g.archived)
        .flatMap((g) => g.rules.filter((r) => !r.archived && r.mistakeTagId === mistakeTagId).map((r) => ({ model: e.model.name, group: g.title, rule: r.text }))),
    );
}

export type { LibraryCategory, LibraryTag };
