"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import { useIsLabRoute } from "./lab-route";

function subscribe(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributeFilter: ["data-design"] });
  return () => observer.disconnect();
}

function readPremium(): boolean {
  return document.documentElement.dataset.design === "premium";
}

// Some lab routes also render variant="app". Only the signed-in layout opts into live data.
const LiveShell = createContext(false);
export const LiveShellProvider = LiveShell.Provider;
export const useLiveShell = () => useContext(LiveShell);

export function usePremiumDesign(): boolean {
  const live = useLiveShell();
  const preview = useSyncExternalStore(subscribe, readPremium, () => false);
  return live || preview;
}

export function isLabPremiumPreview(isLab: boolean, live: boolean, preview: boolean): boolean {
  return isLab && !live && preview;
}

/**
 * Strictly lab-only gate for staged visual previews that must never activate on signed-in pages.
 * Requires the `/lab/*` route provider, a non-live shell, and the reactive `data-design="premium"` switch.
 */
export function useLabPremiumPreview(): boolean {
  const isLab = useIsLabRoute();
  const live = useLiveShell();
  const preview = useSyncExternalStore(subscribe, readPremium, () => false);
  return isLabPremiumPreview(isLab, live, preview);
}

/** Signed-in Dashboard and explicitly selected lab previews only. */
export function usePremiumDashboard(): boolean {
  const live = useLiveShell();
  const preview = useLabPremiumPreview();
  return live || preview;
}
