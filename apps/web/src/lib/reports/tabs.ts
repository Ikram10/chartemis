/**
 * The Reports tabs (design-direction §2.8) as plain data, so server and client code share them (a
 * value read from a "use client" module on the server is only a reference, 3R-0a B1).
 */
export type BucketTab = "day-time" | "symbols" | "risk" | "wins-losses" | "psychology";
export type ReportsTab = "performance" | "overview" | "tags" | "models" | BucketTab | "compare" | "calendar" | "recaps";

/** The bucket reports under the Reports menu (5D), in menu order. */
export const BUCKET_TABS: readonly { readonly id: BucketTab; readonly label: string }[] = [
  { id: "day-time", label: "Day & time" },
  { id: "symbols", label: "Symbols" },
  { id: "risk", label: "Risk" },
  { id: "wins-losses", label: "Wins vs losses" },
  { id: "psychology", label: "Mood & psychology" },
];

export const isBucketTab = (t: string): t is BucketTab => BUCKET_TABS.some((b) => b.id === t);
