import type { Route } from "next";

/** Every lab screen. The index page and (from 1B-ii) the screenshot script read this list. */
export const LAB_ROUTES: readonly { path: Route; title: string; description: string }[] = [
  {
    path: "/lab/system",
    title: "Design system",
    description: "Tokens, type, primitives and components in both themes.",
  },
];
