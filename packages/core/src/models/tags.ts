/**
 * One tag library per user (Phase 3R): no versions and no structural locks. A category can be
 * "pick one" (at most one of its tags on a trade) and "required" (a trade it applies to carries
 * one). Categories and tags can be scoped to models; a trade with no model (a discretionary idea
 * outside every model, Q101) carries only what allows "no model".
 */

export type TagCategoryKind = "mistakes" | "setups" | "custom";

/** Which trades a category or tag applies to. */
export interface TagScopeRule {
  /** Model ids it applies to; empty = every model. */
  readonly models: readonly string[];
  /** Whether a trade with no model may carry it. */
  readonly noModel: boolean;
}

export interface LibraryTag extends TagScopeRule {
  readonly id: string;
  readonly value: string;
  readonly description?: string;
  /** Older names that map onto this tag. */
  readonly aliases?: readonly string[];
  readonly archived: boolean;
}

export interface LibraryCategory extends TagScopeRule {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly kind: TagCategoryKind;
  readonly pickOne: boolean;
  readonly required: boolean;
  readonly archived: boolean;
  readonly tags: readonly LibraryTag[];
}

export type TagLibrary = readonly LibraryCategory[];

export function inScope(scope: TagScopeRule, modelId: string | null): boolean {
  if (modelId === null) return scope.noModel;
  return scope.models.length === 0 || scope.models.includes(modelId);
}

/** The categories, each with its tags, that a trade of this model (or none) can carry. */
export function tagsForTrade(library: TagLibrary, modelId: string | null): TagLibrary {
  return library
    .filter((c) => !c.archived && inScope(c, modelId))
    .map((c) => ({ ...c, tags: c.tags.filter((t) => !t.archived && inScope(t, modelId)) }))
    .filter((c) => c.tags.length > 0);
}

/** The library's Mistakes category, if it has one (there is at most one per user). */
export function mistakesCategory(library: TagLibrary): LibraryCategory | undefined {
  return library.find((c) => c.kind === "mistakes" && !c.archived);
}

/**
 * Checks a trade's tags: each exists, is active and applies to the trade's model; a pick-one
 * category has at most one; a required category that offers this model a tag has exactly one
 * or more. Returns plain problems; empty means valid.
 */
export function checkTags(library: TagLibrary, modelId: string | null, tagIds: readonly string[]): string[] {
  const problems: string[] = [];
  const found = new Map<string, LibraryTag[]>();
  for (const id of tagIds) {
    const category = library.find((c) => c.tags.some((t) => t.id === id));
    const tag = category?.tags.find((t) => t.id === id);
    if (!category || !tag) {
      problems.push(`Unknown tag ${id}.`);
      continue;
    }
    if (category.archived || tag.archived) problems.push(`${tag.value} is archived.`);
    else if (!inScope(category, modelId) || !inScope(tag, modelId)) problems.push(`${tag.value} doesn't apply to this trade's model.`);
    found.set(category.id, [...(found.get(category.id) ?? []), tag]);
  }
  for (const category of tagsForTrade(library, modelId)) {
    const chosen = found.get(category.id) ?? [];
    if (category.pickOne && chosen.length > 1) problems.push(`${category.label}: pick one, not ${chosen.length}.`);
    if (category.required && chosen.length === 0) problems.push(`${category.label}: one is needed.`);
  }
  return problems;
}
