/**
 * The tag reports the live Reports menu offers (Phase 5C-ii): your own tag categories in your order, then
 * your Mistakes categories, ranked by cost. Pure, so it is tested without a database.
 *
 * - Model, execution window and session aren't tags: Models and rules and Day & time report them, so their
 *   old tag tabs lead there (`FIELD_REPORTS`, 25 Dec 2026).
 * - Archived categories are left out of the menu; a past trade keeps its tags, so an archived tag
 *   still reports under its category while that category is listed.
 */
import type { TagLibrary } from "@chartemis/core";
import type { TagReportSpec } from "./figures";

/** Where the tag tabs of a trade's own fields went. */
export const FIELD_REPORTS: Readonly<Record<string, "models" | "day-time">> = { model: "models", window: "day-time", session: "day-time" };

export function reportCategories(library: TagLibrary): TagReportSpec[] {
  const own = library.filter((c) => !c.archived);
  return [
    ...own.filter((c) => c.kind !== "mistakes").map((c) => ({ id: c.id, label: c.label })),
    ...own.filter((c) => c.kind === "mistakes").map((c) => ({ id: c.id, label: c.label, mistakes: true })),
  ];
}

/** Every tag's description, by `category:value`, for the tag report's chips (archived tags too). */
export function tagDescriptions(library: TagLibrary): Readonly<Record<string, string>> {
  return Object.fromEntries(library.flatMap((c) => c.tags.flatMap((t) => (t.description ? [[`${c.id}:${t.value}`, t.description] as const] : []))));
}
