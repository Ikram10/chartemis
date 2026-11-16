import type { Route } from "next";

/** Every lab screen. The index page and the screenshot script (`pnpm screens`) read this list. */
export const LAB_ROUTES: readonly { path: Route; title: string; description: string }[] = [
  {
    path: "/lab/system",
    title: "Design system",
    description: "Tokens, type, primitives and components in both themes.",
  },
];
