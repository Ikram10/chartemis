"use client";

import { useSyncExternalStore } from "react";

/**
 * True while a media query matches. Use it where a component must be rendered once in one of two
 * places (an uploader listens for paste, so two copies would upload twice); plain CSS can't do that.
 * `serverValue` is the first render's answer, before the browser can say.
 */
export function useMediaQuery(query: string, serverValue = false): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

/** Tailwind's `xl` breakpoint (80rem). */
export const XL = "(min-width: 80rem)";
