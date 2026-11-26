import { LINE_BREAK } from "./types";
/**
 * Live editing of the tag library (Phase 3R-i-c), the same way as models: every change is an op,
 * applied locally with `applyTagOp`, sent in order to the server's `apply_tag_ops`, and undone with
 * `invertTagOp`. Creates use client ids and are idempotent. Removing is archiving, so history stays.
 * A tag stays in its category (moving one to another category is a new tag).
 */
import type { LibraryCategory, LibraryTag, TagLibrary } from "./tags";

type CategoryFields = Partial<Pick<LibraryCategory, "label" | "description" | "pickOne" | "required" | "models" | "noModel">>;
type TagFields = Partial<Pick<LibraryTag, "value" | "description" | "aliases" | "models" | "noModel">>;

export type TagOp =
  | {
      readonly op: "category.create";
      readonly id: string;
      readonly beforeId: string | null;
      readonly category: Pick<LibraryCategory, "label" | "pickOne" | "required" | "models" | "noModel"> & { readonly description?: string };
    }
  | { readonly op: "category.update"; readonly id: string; readonly fields: CategoryFields }
  | { readonly op: "category.move"; readonly id: string; readonly beforeId: string | null }
  | { readonly op: "category.archive"; readonly id: string }
  | { readonly op: "category.restore"; readonly id: string }
  | {
      readonly op: "tag.create";
      readonly id: string;
      readonly categoryId: string;
      readonly beforeId: string | null;
      readonly tag: Pick<LibraryTag, "value" | "models" | "noModel"> & { readonly description?: string; readonly aliases?: readonly string[] };
    }
  | { readonly op: "tag.update"; readonly id: string; readonly fields: TagFields }
  | { readonly op: "tag.move"; readonly id: string; readonly beforeId: string | null }
  | { readonly op: "tag.archive"; readonly id: string }
  | { readonly op: "tag.restore"; readonly id: string };

export class TagOpError extends Error {}

function withFields<T extends object>(target: T, fields: object): T {
  const next: Record<string, unknown> = { ...(target as Record<string, unknown>), ...fields };
  for (const [k, v] of Object.entries(fields)) if (v === undefined) delete next[k];
  return next as T;
}

function insertBefore<T extends { readonly id: string }>(list: readonly T[], item: T, beforeId: string | null): T[] {
  const at = beforeId === null ? -1 : list.findIndex((x) => x.id === beforeId);
  return at < 0 ? [...list, item] : [...list.slice(0, at), item, ...list.slice(at)];
}

function nextId<T extends { readonly id: string }>(list: readonly T[], id: string): string | null {
  const at = list.findIndex((x) => x.id === id);
  return list[at + 1]?.id ?? null;
}

function categoryOf(library: TagLibrary, id: string): LibraryCategory {
  const category = library.find((c) => c.id === id);
  if (!category) throw new TagOpError(`No category ${id} in the library.`);
  return category;
}

function tagOf(library: TagLibrary, id: string): { category: LibraryCategory; tag: LibraryTag } {
  for (const category of library) {
    const tag = category.tags.find((t) => t.id === id);
    if (tag) return { category, tag };
  }
  throw new TagOpError(`No tag ${id} in the library.`);
}

const mapCategory = (library: TagLibrary, id: string, f: (c: LibraryCategory) => LibraryCategory): TagLibrary =>
  library.map((c) => (c.id === id ? f(c) : c));

const mapTag = (library: TagLibrary, id: string, f: (t: LibraryTag) => LibraryTag): TagLibrary =>
  library.map((c) => ({ ...c, tags: c.tags.map((t) => (t.id === id ? f(t) : t)) }));

export function applyTagOp(library: TagLibrary, op: TagOp): TagLibrary {
  switch (op.op) {
    case "category.create": {
      if (library.some((c) => c.id === op.id)) return library;
      const category: LibraryCategory = withFields<LibraryCategory>({ ...op.category, id: op.id, kind: "custom", archived: false, tags: [] }, {});
      return insertBefore(library, category, op.beforeId);
    }
    case "category.update":
      categoryOf(library, op.id);
      return mapCategory(library, op.id, (c) => withFields(c, op.fields));
    case "category.move": {
      const category = categoryOf(library, op.id);
      if (op.beforeId === op.id) return library;
      return insertBefore(library.filter((c) => c.id !== op.id), category, op.beforeId);
    }
    case "category.archive":
    case "category.restore":
      categoryOf(library, op.id);
      return mapCategory(library, op.id, (c) => ({ ...c, archived: op.op === "category.archive" }));
    case "tag.create": {
      if (library.some((c) => c.tags.some((t) => t.id === op.id))) return library;
      categoryOf(library, op.categoryId);
      const tag = withFields<LibraryTag>({ ...op.tag, id: op.id, archived: false }, {});
      return mapCategory(library, op.categoryId, (c) => ({ ...c, tags: insertBefore(c.tags, tag, op.beforeId) }));
    }
    case "tag.update":
      tagOf(library, op.id);
      return mapTag(library, op.id, (t) => withFields(t, op.fields));
    case "tag.move": {
      const { category, tag } = tagOf(library, op.id);
      if (op.beforeId === op.id) return library;
      return mapCategory(library, category.id, (c) => ({ ...c, tags: insertBefore(c.tags.filter((t) => t.id !== op.id), tag, op.beforeId) }));
    }
    case "tag.archive":
    case "tag.restore":
      tagOf(library, op.id);
      return mapTag(library, op.id, (t) => ({ ...t, archived: op.op === "tag.archive" }));
  }
}

export function applyTagOps(library: TagLibrary, ops: readonly TagOp[]): TagLibrary {
  return ops.reduce(applyTagOp, library);
}

function previous(target: object, fields: object): Record<string, unknown> {
  const t = target as Record<string, unknown>;
  return Object.fromEntries(Object.keys(fields).map((k) => [k, t[k]]));
}

/** The op that undoes `op`, computed against the library *before* `op` is applied. */
export function invertTagOp(before: TagLibrary, op: TagOp): TagOp {
  switch (op.op) {
    case "category.create":
      return { op: "category.archive", id: op.id };
    case "category.update":
      return { op: "category.update", id: op.id, fields: previous(categoryOf(before, op.id), op.fields) as CategoryFields };
    case "category.move":
      return { op: "category.move", id: op.id, beforeId: nextId(before, op.id) };
    case "category.archive":
      return { op: "category.restore", id: op.id };
    case "category.restore":
      return { op: "category.archive", id: op.id };
    case "tag.create":
      return { op: "tag.archive", id: op.id };
    case "tag.update":
      return { op: "tag.update", id: op.id, fields: previous(tagOf(before, op.id).tag, op.fields) as TagFields };
    case "tag.move": {
      const { category } = tagOf(before, op.id);
      return { op: "tag.move", id: op.id, beforeId: nextId(category.tags, op.id) };
    }
    case "tag.archive":
      return { op: "tag.restore", id: op.id };
    case "tag.restore":
      return { op: "tag.archive", id: op.id };
  }
}

export const TAG_LIMITS = { label: 60, value: 60, description: 1000, aliases: 20 } as const;

/** What the library must satisfy to be saved; the database checks the same in `apply_tag_ops`. */
export function tagLibraryProblems(library: TagLibrary): string[] {
  const problems: string[] = [];
  const activeMistakes = library.filter((c) => c.kind === "mistakes" && !c.archived);
  if (activeMistakes.length > 1) problems.push("There can be only one Mistakes category.");
  const labels = new Set<string>();
  library.forEach((category, ci) => {
    const label = category.label.trim();
    const where = label || `Category ${ci + 1}`;
    if (!label) problems.push(`Category ${ci + 1} needs a name.`);
    else if (label.length > TAG_LIMITS.label) problems.push(`${where}: the name is longer than ${TAG_LIMITS.label} characters.`);
    else if (LINE_BREAK.test(category.label)) problems.push(`${where}: a name is one line.`);
    else if (!category.archived) {
      if (labels.has(label.toLowerCase())) problems.push(`${where}: another category has this name.`);
      labels.add(label.toLowerCase());
    }
    if ((category.description ?? "").length > TAG_LIMITS.description) problems.push(`${where}: the description is too long.`);
    if (category.kind === "mistakes" && category.archived) problems.push("The Mistakes category can't be archived.");
    const values = new Set<string>();
    category.tags.forEach((tag, ti) => {
      const value = tag.value.trim();
      const at = `${where}, tag ${ti + 1}`;
      if (!value) problems.push(`${at} needs a name.`);
      else if (value.length > TAG_LIMITS.value) problems.push(`${at} is longer than ${TAG_LIMITS.value} characters.`);
      else if (LINE_BREAK.test(tag.value)) problems.push(`${at}: a tag is one line.`);
      else if (!tag.archived) {
        if (values.has(value.toLowerCase())) problems.push(`${where}: "${value}" is there twice.`);
        values.add(value.toLowerCase());
      }
      if ((tag.description ?? "").length > TAG_LIMITS.description) problems.push(`${at}: the description is too long.`);
      if ((tag.aliases ?? []).length > TAG_LIMITS.aliases) problems.push(`${at}: too many older names.`);
    });
  });
  return problems;
}
