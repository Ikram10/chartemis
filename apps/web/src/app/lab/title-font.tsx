"use client";

import { useEffect, useSyncExternalStore } from "react";
import { SegmentedControl } from "@/components/segmented-control";

/**
 * The Q-E trial (Phase 3R-0b): page titles in Inter rather than Cinzel, lab only. The choice is a
 * per-browser lab convenience; it sets data-title-font on <html> while a lab page is open and
 * removes it on the way out, so the real app keeps Cinzel until Ikram decides.
 */
export type TitleFont = "cinzel" | "inter" | "inter-24";

/** Also read by the early script in `lab/layout.tsx`; keep the two in step. */
const TITLE_FONT_KEY = "chartemis-lab-title-font";
const FONTS: readonly TitleFont[] = ["cinzel", "inter", "inter-24"];
const listeners = new Set<() => void>();

function read(): TitleFont {
  try {
    const stored = window.localStorage.getItem(TITLE_FONT_KEY);
    return FONTS.includes(stored as TitleFont) ? (stored as TitleFont) : "cinzel";
  } catch {
    return "cinzel";
  }
}

function apply(font: TitleFont) {
  if (font === "cinzel") delete document.documentElement.dataset.titleFont;
  else document.documentElement.dataset.titleFont = font;
}

function write(font: TitleFont) {
  try {
    window.localStorage.setItem(TITLE_FONT_KEY, font);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  apply(font);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Mounted once in the lab layout: applies the stored choice on every lab page, and clears it on leaving the lab. */
export function LabTitleFont() {
  useEffect(() => {
    apply(read());
    return () => {
      delete document.documentElement.dataset.titleFont;
    };
  }, []);
  return null;
}

/** The lab-wide switch (lab index and the title comparison page). */
export function TitleFontSwitch() {
  const font = useSyncExternalStore(subscribe, read, () => "cinzel" as TitleFont);
  return (
    <SegmentedControl<TitleFont>
      label="Page title font (lab trial)"
      value={font}
      onValueChange={write}
      options={[
        { value: "cinzel", label: "Cinzel 28" },
        { value: "inter", label: "Inter 28" },
        { value: "inter-24", label: "Inter 24" },
      ]}
    />
  );
}
