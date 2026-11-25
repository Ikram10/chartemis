/**
 * Rebuilds the ops a browser sends, field by field, before they reach the database (0015 checks
 * again). Anything unexpected makes the whole batch unreadable (null), never a partial save.
 * Ids in the app are uuids; text is trimmed of nothing (the editor already did) but must be one line.
 */
import { APPLIES_TO, LINE_BREAK, MODEL_LIMITS, RULE_KINDS, TAG_LIMITS, type AppliesTo, type RuleKind } from "@chartemis/core";
import type { WireModelOp, WireTagOp } from "@/components/models-next/store";

export const MAX_OPS = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class Unreadable extends Error {}
const fail = (): never => {
  throw new Unreadable();
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const uuid = (v: unknown): string => (typeof v === "string" && UUID.test(v) ? v.toLowerCase() : fail());
const uuidOrNull = (v: unknown): string | null => (v === null ? null : uuid(v));
const rev = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 1 && v < 2 ** 31 ? v : fail());
const bool = (v: unknown): boolean => (typeof v === "boolean" ? v : fail());
function line(v: unknown, max: number, { blank = false } = {}): string {
  if (typeof v !== "string" || v.length > max || LINE_BREAK.test(v)) return fail();
  if (!blank && !v.trim()) return fail();
  return v;
}
const textOrNull = (v: unknown, max: number): string | null => (v === null ? null : typeof v === "string" && v.length <= max ? v : fail());
const kind = (v: unknown): RuleKind => (RULE_KINDS.includes(v as RuleKind) ? (v as RuleKind) : fail());
const appliesTo = (v: unknown): AppliesTo => (APPLIES_TO.includes(v as AppliesTo) ? (v as AppliesTo) : fail());
const fraction = (v: unknown): number | null => (v === null ? null : typeof v === "number" && v > 0 && v <= 1 ? v : fail());
const minR = (v: unknown): number | null => (v === null ? null : typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 100 ? v : fail());
const uuids = (v: unknown): string[] => (Array.isArray(v) && v.length <= 200 ? [...new Set(v.map(uuid))] : fail());
const aliases = (v: unknown): string[] =>
  v === null ? [] : Array.isArray(v) && v.length <= TAG_LIMITS.aliases ? v.map((a) => line(a, TAG_LIMITS.value)) : fail();

/** Copies only the listed keys, each through its own check; any other key fails. */
function fields<T extends Record<string, (v: unknown) => unknown>>(v: unknown, spec: T): { [K in keyof T]?: ReturnType<T[K]> } {
  if (!isObj(v)) return fail();
  const out: Record<string, unknown> = {};
  for (const [k, value] of Object.entries(v)) {
    const check = spec[k];
    if (!check) return fail();
    out[k] = check(value);
  }
  if (Object.keys(out).length === 0) return fail();
  return out as { [K in keyof T]?: ReturnType<T[K]> };
}

const MODEL_FIELDS = {
  name: (v: unknown) => line(v, MODEL_LIMITS.name),
  description: (v: unknown) => textOrNull(v, MODEL_LIMITS.description) ?? "",
  passMark: fraction,
  minR,
};
const GROUP_FIELDS = { title: (v: unknown) => line(v, MODEL_LIMITS.groupTitle), graded: bool };
const RULE_FIELDS = {
  text: (v: unknown) => line(v, MODEL_LIMITS.ruleText),
  detail: (v: unknown) => textOrNull(v, MODEL_LIMITS.ruleDetail),
  kind,
  appliesTo,
  mistakeTagId: uuidOrNull,
};

function modelOp(v: unknown): WireModelOp {
  if (!isObj(v)) return fail();
  const r = v.rev === undefined ? undefined : rev(v.rev);
  const withRev = <T extends object>(op: T) => (r === undefined ? fail() : { ...op, rev: r });
  switch (v.op) {
    case "model.update":
      return withRev({ op: "model.update" as const, fields: fields(v.fields, MODEL_FIELDS) });
    case "group.create":
      return { op: "group.create", id: uuid(v.id), title: line(v.title, MODEL_LIMITS.groupTitle), graded: bool(v.graded), beforeId: uuidOrNull(v.beforeId) };
    case "group.update":
      return withRev({ op: "group.update" as const, id: uuid(v.id), fields: fields(v.fields, GROUP_FIELDS) });
    case "group.move":
      return withRev({ op: "group.move" as const, id: uuid(v.id), beforeId: uuidOrNull(v.beforeId) });
    case "group.archive":
    case "group.restore":
      return withRev({ op: v.op, id: uuid(v.id) });
    case "rule.create": {
      const rule = isObj(v.rule) ? v.rule : fail();
      return {
        op: "rule.create",
        id: uuid(v.id),
        groupId: uuid(v.groupId),
        beforeId: uuidOrNull(v.beforeId),
        rule: {
          text: line(rule.text, MODEL_LIMITS.ruleText),
          detail: textOrNull(rule.detail ?? null, MODEL_LIMITS.ruleDetail) ?? undefined,
          kind: kind(rule.kind),
          appliesTo: appliesTo(rule.appliesTo),
          mistakeTagId: uuidOrNull(rule.mistakeTagId ?? null),
        },
      };
    }
    case "rule.update":
      return withRev({ op: "rule.update" as const, id: uuid(v.id), fields: fields(v.fields, RULE_FIELDS) as never });
    case "rule.move":
      return withRev({ op: "rule.move" as const, id: uuid(v.id), groupId: uuid(v.groupId), beforeId: uuidOrNull(v.beforeId) });
    case "rule.archive":
    case "rule.restore":
      return withRev({ op: v.op, id: uuid(v.id) });
    default:
      return fail();
  }
}

const SCOPE_FIELDS = { models: uuids, noModel: bool };
const CATEGORY_FIELDS = {
  label: (v: unknown) => line(v, TAG_LIMITS.label),
  description: (v: unknown) => textOrNull(v, TAG_LIMITS.description),
  pickOne: bool,
  required: bool,
  ...SCOPE_FIELDS,
};
const TAG_FIELDS = {
  value: (v: unknown) => line(v, TAG_LIMITS.value),
  description: (v: unknown) => textOrNull(v, TAG_LIMITS.description),
  aliases,
  ...SCOPE_FIELDS,
};

function tagOp(v: unknown): WireTagOp {
  if (!isObj(v)) return fail();
  const r = v.rev === undefined ? undefined : rev(v.rev);
  const withRev = <T extends object>(op: T) => (r === undefined ? fail() : { ...op, rev: r });
  switch (v.op) {
    case "category.create": {
      const c = isObj(v.category) ? v.category : fail();
      return {
        op: "category.create",
        id: uuid(v.id),
        beforeId: uuidOrNull(v.beforeId),
        category: { label: line(c.label, TAG_LIMITS.label), pickOne: bool(c.pickOne), required: bool(c.required), models: uuids(c.models), noModel: bool(c.noModel) },
      };
    }
    case "category.update":
      return withRev({ op: "category.update" as const, id: uuid(v.id), fields: fields(v.fields, CATEGORY_FIELDS) as never });
    case "category.move":
      return withRev({ op: "category.move" as const, id: uuid(v.id), beforeId: uuidOrNull(v.beforeId) });
    case "category.archive":
    case "category.restore":
      return withRev({ op: v.op, id: uuid(v.id) });
    case "tag.create": {
      const t = isObj(v.tag) ? v.tag : fail();
      return {
        op: "tag.create",
        id: uuid(v.id),
        categoryId: uuid(v.categoryId),
        beforeId: uuidOrNull(v.beforeId),
        tag: { value: line(t.value, TAG_LIMITS.value), models: uuids(t.models), noModel: bool(t.noModel) },
      };
    }
    case "tag.update":
      return withRev({ op: "tag.update" as const, id: uuid(v.id), fields: fields(v.fields, TAG_FIELDS) as never });
    case "tag.move":
      return withRev({ op: "tag.move" as const, id: uuid(v.id), beforeId: uuidOrNull(v.beforeId) });
    case "tag.archive":
    case "tag.restore":
      return withRev({ op: v.op, id: uuid(v.id) });
    default:
      return fail();
  }
}

function list<T>(input: unknown, one: (v: unknown) => T): T[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_OPS) return null;
  try {
    return input.map(one);
  } catch (e) {
    if (e instanceof Unreadable) return null;
    throw e;
  }
}

export const parseModelOps = (input: unknown): WireModelOp[] | null => list(input, modelOp);
export const parseTagOps = (input: unknown): WireTagOp[] | null => list(input, tagOp);
export const parseId = (input: unknown): string | null => (typeof input === "string" && UUID.test(input) ? input.toLowerCase() : null);
export const parseIds = (input: unknown): string[] | null => {
  try {
    return Array.isArray(input) && input.length <= MAX_OPS ? uuids(input) : null;
  } catch {
    return null;
  }
};
export const parseRev = (input: unknown): number | null => (typeof input === "number" && Number.isInteger(input) && input >= 1 && input < 2 ** 31 ? input : null);
