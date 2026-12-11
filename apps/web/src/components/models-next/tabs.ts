/** A model page's tabs (3R). A plain module, so server pages read the real list (bug B1). */
export const NEXT_MODEL_TABS = ["overview", "rules", "trades", "missed", "notes"] as const;
export type NextModelTab = (typeof NEXT_MODEL_TABS)[number];
export const isNextModelTab = (v: string): v is NextModelTab => (NEXT_MODEL_TABS as readonly string[]).includes(v);

/** Tabs shown in live production (P0-4: Notes is hidden until model-linked notes exist). */
export const LIVE_MODEL_TABS = ["overview", "rules", "trades", "missed"] as const;
export type LiveModelTab = (typeof LIVE_MODEL_TABS)[number];
export const isLiveModelTab = (v: string): v is LiveModelTab => (LIVE_MODEL_TABS as readonly string[]).includes(v);

export const NEXT_MODEL_TAB_LABEL: Readonly<Record<NextModelTab, string>> = { overview: "Overview", rules: "Rules", trades: "Trades", missed: "Missed trades", notes: "Notes" };
