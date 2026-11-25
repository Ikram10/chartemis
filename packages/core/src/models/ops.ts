/**
 * Live editing of a model (Phase 3R): every change is an op. The editor applies ops locally with
 * `applyOp`, sends them to the server in order, and keeps `invertOp` results as its Undo stack.
 * The same reducer runs in tests, so the server's `apply_model_ops` can be checked against it.
 * Creates use ids chosen by the client and are idempotent: creating an id that exists changes
 * nothing. Removing is archiving, so history stays (Q-D); Undo of a create archives it.
 */
import type { ModelRule, ModelRuleGroup, TradingModel } from "./types";

type ModelFields = Partial<Pick<TradingModel, "name" | "description" | "passMark" | "minR">>;
type GroupFields = Partial<Pick<ModelRuleGroup, "title" | "graded">>;
type RuleFields = Partial<Pick<ModelRule, "text" | "detail" | "kind" | "appliesTo" | "mistakeTagId">>;

export type ModelOp =
  | { readonly op: "model.update"; readonly fields: ModelFields }
  | { readonly op: "group.create"; readonly id: string; readonly title: string; readonly graded: boolean; readonly beforeId: string | null }
  | { readonly op: "group.update"; readonly id: string; readonly fields: GroupFields }
  | { readonly op: "group.move"; readonly id: string; readonly beforeId: string | null }
  | { readonly op: "group.archive"; readonly id: string }
  | { readonly op: "group.restore"; readonly id: string }
  | {
      readonly op: "rule.create";
      readonly id: string;
      readonly groupId: string;
      readonly beforeId: string | null;
      readonly rule: Omit<ModelRule, "id" | "archived">;
    }
  | { readonly op: "rule.update"; readonly id: string; readonly fields: RuleFields }
  | { readonly op: "rule.move"; readonly id: string; readonly groupId: string; readonly beforeId: string | null }
  | { readonly op: "rule.archive"; readonly id: string }
  | { readonly op: "rule.restore"; readonly id: string };

export class ModelOpError extends Error {}

/** Sets fields; a field given as undefined is removed (only `detail` is optional). */
function withFields<T extends object>(target: T, fields: object): T {
  const next: Record<string, unknown> = { ...(target as Record<string, unknown>), ...fields };
  for (const [k, v] of Object.entries(fields)) if (v === undefined) delete next[k];
  return next as T;
}

/** Inserts before `beforeId`, or at the end when it is null or not in the list. */
function insertBefore<T extends { readonly id: string }>(list: readonly T[], item: T, beforeId: string | null): T[] {
  const at = beforeId === null ? -1 : list.findIndex((x) => x.id === beforeId);
  return at < 0 ? [...list, item] : [...list.slice(0, at), item, ...list.slice(at)];
}

/** The id of the item after `id`, or null when it is last: where to put it back on Undo. */
function nextId<T extends { readonly id: string }>(list: readonly T[], id: string): string | null {
  const at = list.findIndex((x) => x.id === id);
  return list[at + 1]?.id ?? null;
}

function groupOf(model: TradingModel, id: string): ModelRuleGroup {
  const group = model.groups.find((g) => g.id === id);
  if (!group) throw new ModelOpError(`No group ${id} in this model.`);
  return group;
}

function ruleOf(model: TradingModel, id: string): { group: ModelRuleGroup; rule: ModelRule } {
  for (const group of model.groups) {
    const rule = group.rules.find((r) => r.id === id);
    if (rule) return { group, rule };
  }
  throw new ModelOpError(`No rule ${id} in this model.`);
}

function mapGroup(model: TradingModel, id: string, f: (g: ModelRuleGroup) => ModelRuleGroup): TradingModel {
  return { ...model, groups: model.groups.map((g) => (g.id === id ? f(g) : g)) };
}

function mapRule(model: TradingModel, id: string, f: (r: ModelRule) => ModelRule): TradingModel {
  return { ...model, groups: model.groups.map((g) => ({ ...g, rules: g.rules.map((r) => (r.id === id ? f(r) : r)) })) };
}

export function applyOp(model: TradingModel, op: ModelOp): TradingModel {
  switch (op.op) {
    case "model.update":
      return withFields(model, op.fields);
    case "group.create": {
      if (model.groups.some((g) => g.id === op.id)) return model;
      const group: ModelRuleGroup = { id: op.id, title: op.title, graded: op.graded, archived: false, rules: [] };
      return { ...model, groups: insertBefore(model.groups, group, op.beforeId) };
    }
    case "group.update":
      groupOf(model, op.id);
      return mapGroup(model, op.id, (g) => withFields(g, op.fields));
    case "group.move": {
      const group = groupOf(model, op.id);
      if (op.beforeId === op.id) return model;
      return { ...model, groups: insertBefore(model.groups.filter((g) => g.id !== op.id), group, op.beforeId) };
    }
    case "group.archive":
    case "group.restore":
      groupOf(model, op.id);
      return mapGroup(model, op.id, (g) => ({ ...g, archived: op.op === "group.archive" }));
    case "rule.create": {
      if (model.groups.some((g) => g.rules.some((r) => r.id === op.id))) return model;
      groupOf(model, op.groupId);
      const rule = withFields<ModelRule>({ ...op.rule, id: op.id, archived: false }, {});
      return mapGroup(model, op.groupId, (g) => ({ ...g, rules: insertBefore(g.rules, rule, op.beforeId) }));
    }
    case "rule.update":
      ruleOf(model, op.id);
      return mapRule(model, op.id, (r) => withFields(r, op.fields));
    case "rule.move": {
      const { rule } = ruleOf(model, op.id);
      groupOf(model, op.groupId);
      if (op.beforeId === op.id) return model;
      const without: TradingModel = { ...model, groups: model.groups.map((g) => ({ ...g, rules: g.rules.filter((r) => r.id !== op.id) })) };
      return mapGroup(without, op.groupId, (g) => ({ ...g, rules: insertBefore(g.rules, rule, op.beforeId) }));
    }
    case "rule.archive":
    case "rule.restore":
      ruleOf(model, op.id);
      return mapRule(model, op.id, (r) => ({ ...r, archived: op.op === "rule.archive" }));
  }
}

export function applyOps(model: TradingModel, ops: readonly ModelOp[]): TradingModel {
  return ops.reduce(applyOp, model);
}

/** The values `fields` would replace, so applying them puts the target back. */
function previous(target: object, fields: object): Record<string, unknown> {
  const t = target as Record<string, unknown>;
  return Object.fromEntries(Object.keys(fields).map((k) => [k, t[k]]));
}

/**
 * The op that undoes `op`, computed against the model *before* `op` is applied. Undo of a create
 * archives the new row (ids are never reused, so its history stays clean).
 */
export function invertOp(before: TradingModel, op: ModelOp): ModelOp {
  switch (op.op) {
    case "model.update":
      return { op: "model.update", fields: previous(before, op.fields) as ModelFields };
    case "group.create":
      return { op: "group.archive", id: op.id };
    case "group.update":
      return { op: "group.update", id: op.id, fields: previous(groupOf(before, op.id), op.fields) as GroupFields };
    case "group.move":
      return { op: "group.move", id: op.id, beforeId: nextId(before.groups, op.id) };
    case "group.archive":
      return { op: "group.restore", id: op.id };
    case "group.restore":
      return { op: "group.archive", id: op.id };
    case "rule.create":
      return { op: "rule.archive", id: op.id };
    case "rule.update":
      return { op: "rule.update", id: op.id, fields: previous(ruleOf(before, op.id).rule, op.fields) as RuleFields };
    case "rule.move": {
      const { group } = ruleOf(before, op.id);
      return { op: "rule.move", id: op.id, groupId: group.id, beforeId: nextId(group.rules, op.id) };
    }
    case "rule.archive":
      return { op: "rule.restore", id: op.id };
    case "rule.restore":
      return { op: "rule.archive", id: op.id };
  }
}
