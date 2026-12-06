/** Saved views (V1.1 P1-11, 0029): one per name and screen. */
export type ViewScreen = "dashboard" | "trades" | "reports";

export interface SavedView {
  readonly id: string;
  readonly name: string;
  /** The URL's query string, without "?". */
  readonly query: string;
}

export type ViewSaveResult = { readonly ok: true; readonly view: SavedView } | { readonly ok: false; readonly message: string };
export type ViewDeleteResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

/** The app saves through 0029; the lab keeps views in memory. */
export interface SavedViewsBackend {
  save(screen: ViewScreen, name: string, query: string): Promise<ViewSaveResult>;
  remove(id: string): Promise<ViewDeleteResult>;
}

/** Which screen a path belongs to, or null where views aren't offered. */
export function screenOf(pathname: string): ViewScreen | null {
  if (pathname === "/" || pathname === "/dashboard") return "dashboard";
  if (pathname === "/trades" || pathname.startsWith("/trades/")) return "trades";
  if (pathname.startsWith("/reports")) return "reports";
  return null;
}

/** The lab's sample views (no database). */
export const LAB_VIEWS: readonly SavedView[] = [
  { id: "lab-london", name: "London session", query: "session=london" },
  { id: "lab-losers", name: "Losers only", query: "result=loss" },
];
