/**
 * The tag reports the live Reports menu offers (Phase 5C-ii): Model first (a field, reported like a
 * tag), then your own tag categories in your order, then Execution window and Session (derived from
 * the open time, design-direction §4), then your Mistakes categories, ranked by cost. Pure, so it is
 * tested without a database.
 *
 * - Archived categories are left out of the menu; a past trade keeps its tags, so an archived tag
 *   still reports under its category while that category is listed.
 * - Model, window and session each have a bucket for trades with none ("No model", "No window",
 *   "No session"; 4B-ii note: a trade opened outside every window has neither).
 */
import type { TagLibrary } from "@chartemis/core";
import type { TagReportSpec } from "./figures";

export const MODEL_CATEGORY = "model";
export const WINDOW_CATEGORY = "window";
export const SESSION_CATEGORY = "session";

export function reportCategories(library: TagLibrary, models: readonly { readonly id: string; readonly name: string }[]): TagReportSpec[] {
  const name = new Map(models.map((m) => [m.id, m.name]));
  const own = library.filter((c) => !c.archived);
  return [
    { id: MODEL_CATEGORY, label: "Model", valuesOf: (t) => (t.model ? [t.model] : []), noneLabel: "No model", labelOf: (v) => name.get(v) ?? "Deleted model" },
    ...own.filter((c) => c.kind !== "mistakes").map((c) => ({ id: c.id, label: c.label })),
    { id: WINDOW_CATEGORY, label: "Execution window", valuesOf: (t) => (t.window ? [t.window] : []), noneLabel: "No window" },
    { id: SESSION_CATEGORY, label: "Session", valuesOf: (t) => (t.session ? [t.session] : []), noneLabel: "No session" },
    ...own.filter((c) => c.kind === "mistakes").map((c) => ({ id: c.id, label: c.label, mistakes: true })),
  ];
}

/** Every tag's description, by `category:value`, for the tag report's chips (archived tags too). */
export function tagDescriptions(library: TagLibrary): Readonly<Record<string, string>> {
  return Object.fromEntries(library.flatMap((c) => c.tags.flatMap((t) => (t.description ? [[`${c.id}:${t.value}`, t.description] as const] : []))));
}
