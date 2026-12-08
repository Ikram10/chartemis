"use client";

import { useSyncExternalStore } from "react";
import { FIGURES_STORAGE_KEY } from "./figures-trial";

/** The lab's Archivo trial (design refresh Phase 2): `data-figures="archivo"` on <html>, kept in this browser. */
const listeners = new Set<() => void>();
const read = () => document.documentElement.dataset.figures === "archivo";

export function setArchivoFigures(on: boolean) {
  if (on) document.documentElement.dataset.figures = "archivo";
  else delete document.documentElement.dataset.figures;
  try {
    window.localStorage.setItem(FIGURES_STORAGE_KEY, on ? "archivo" : "inter");
  } catch {
    // Not remembered across visits, but this page still changes.
  }
  for (const l of listeners) l();
}

export function useArchivoFigures(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => false,
  );
}
