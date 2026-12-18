"use client";

import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributeFilter: ["data-design"] });
  return () => observer.disconnect();
}

function readPremium(): boolean {
  return document.documentElement.dataset.design === "premium";
}

/** True only while the lab-only Premium switch (`data-design="premium"`) is active on `<html>`. */
export function usePremiumDesign(): boolean {
  return useSyncExternalStore(subscribe, readPremium, () => false);
}
