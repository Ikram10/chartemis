import type { Route } from "next";

/** Every lab screen. The index page and the screenshot script (`pnpm screens`) read this list. */
export const LAB_ROUTES: readonly { path: Route; title: string; description: string }[] = [
  {
    path: "/lab/system",
    title: "Design system",
    description: "Tokens, type, primitives and components in both themes.",
  },
  {
    path: "/lab/dashboard",
    title: "Dashboard",
    description: "App shell and the Dashboard with the fixture month; the view-mode switch drives every amount.",
  },
  {
    path: "/lab/dashboard?filters=open" as Route,
    title: "Dashboard, Filters open",
    description: "The Filters panel open over the Dashboard.",
  },
  {
    path: "/lab/collapsed",
    title: "Collapsed sidebar",
    description: "The shell with the sidebar collapsed to its icon rail.",
  },
];
