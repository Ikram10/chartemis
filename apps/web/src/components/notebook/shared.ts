/**
 * Notebook values both the server and the browser use. They can't live in `live-notebook.tsx`: from a
 * "use client" file the server gets a reference to the browser's code, never the function or the text.
 */

/** The day ("YYYY-MM-DD") of an instant in your zone. */
export const dayOf = (iso: string, timeZone: string | null) => new Intl.DateTimeFormat("en-CA", { timeZone: timeZone ?? "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

/** The Weekly reviews folder's key: not a stored folder, so no note can be moved into it. */
export const WEEKLY_FOLDER = "weekly";

/**
 * A folder's name as the Notebook shows it. The day journal is one folder, "Daily": Daily Journal and
 * Sessions Recap are two stored folders over the same entry (Ikram, 25 Dec 2026).
 */
export const folderLabel = (f: { readonly kind: string; readonly name: string }) => (f.kind === "day" ? "Daily" : f.name);
