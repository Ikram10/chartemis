/**
 * A model page's tabs and their names. A plain module (no "use client"), so server code such as
 * page metadata reads the real values: a server file importing these from a "use client" module
 * gets a client reference instead, and the title read "SLQ · undefined · Models" (bug B1, 25 Nov).
 */
export type ModelTab = "overview" | "rules" | "taxonomy" | "trades" | "missed" | "notes" | "versions";

/** A tab's name, for page titles. */
export const MODEL_TAB_LABEL: Readonly<Record<ModelTab, string>> = {
  overview: "Overview",
  rules: "Rules",
  taxonomy: "Taxonomy",
  trades: "Executed trades",
  missed: "Missed trades",
  notes: "Notes",
  versions: "Versions",
};
