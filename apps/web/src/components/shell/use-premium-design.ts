"use client";

import { createContext, useContext, useSyncExternalStore } from "react";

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
