"use client";

import { useSyncExternalStore } from "react";
import { PNL_STORAGE_KEY } from "./pnl-palette-script";

/**
 * Colour-blind P&L (V1.1 P1-12, F12): gains blue and losses orange in place of green and red. A
 * setting of this browser (Ikram, 5 Dec 2026), as the view mode is: no account setting, no migration.
 * It sets `data-pnl="cb"` on <html>, which swaps the laurel and terracotta tokens (globals.css).
 */

const listeners = new Set<() => void>();

const read = () => document.documentElement.dataset.pnl === "cb";

export function setColourBlindPnl(on: boolean) {
  if (on) document.documentElement.dataset.pnl = "cb";
  else delete document.documentElement.dataset.pnl;
  try {
    if (on) window.localStorage.setItem(PNL_STORAGE_KEY, "cb");
    else window.localStorage.removeItem(PNL_STORAGE_KEY);
  } catch {
    // Not remembered across visits, but the colours still change.
  }
  for (const l of listeners) l();
}

export function useColourBlindPnl(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => false,
  );
}
