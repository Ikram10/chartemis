/**
 * The Reports tabs (design-direction §2.8) as plain data, so server and client code share them (a
 * value read from a "use client" module on the server is only a reference, 3R-0a B1).
 */
export type BucketTab = "day-time" | "symbols" | "grades" | "risk" | "wins-losses" | "psychology";
export type ToolTab = "what-if" | "pivot" | "custom-stats";
export type ReportsTab = "performance" | "overview" | "tags" | "models" | BucketTab | ToolTab | "compare" | "calendar" | "recaps";

/** The bucket reports under the Reports menu (5D), in menu order. */
export const BUCKET_TABS: readonly { readonly id: BucketTab; readonly label: string }[] = [
  { id: "day-time", label: "Day & time" },
  { id: "symbols", label: "Symbols" },
  { id: "grades", label: "Rules vs results" },
  { id: "risk", label: "Risk" },
  { id: "wins-losses", label: "Wins vs losses" },
  { id: "psychology", label: "Mood & psychology" },
];

export const isBucketTab = (t: string): t is BucketTab => BUCKET_TABS.some((b) => b.id === t);

/** The tools (5F), under their own menu, in menu order. */
export const TOOL_TABS: readonly { readonly id: ToolTab; readonly label: string }[] = [
  { id: "what-if", label: "What-If" },
  { id: "pivot", label: "Pivot grid" },
  { id: "custom-stats", label: "Custom stats" },
];

export const isToolTab = (t: string): t is ToolTab => TOOL_TABS.some((b) => b.id === t);

/** The page column. With no filter chips, the header's empty chip row takes no space above the tabs. */
export const REPORTS_PAGE = "flex flex-col gap-6 [&>[data-header-secondary]:empty]:hidden";
