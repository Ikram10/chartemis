"use client";

import { useSyncExternalStore } from "react";

/** Settings → Debrief, kept in this browser: the model runs on this PC, so another device has its own. */
export interface DebriefSettings {
  readonly on: boolean;
  readonly model: string;
  readonly address: string;
}

export const DEBRIEF_DEFAULTS: DebriefSettings = { on: false, model: "gemma4:12b", address: "http://127.0.0.1:11434" };

const KEY = "chartemis.debrief";
const CHANGED = "chartemis:debrief";

export function parseDebriefSettings(raw: string | null): DebriefSettings {
  try {
    const v: unknown = JSON.parse(raw ?? "");
    if (typeof v !== "object" || v === null) return DEBRIEF_DEFAULTS;
    const s = v as Record<string, unknown>;
    return {
      on: s.on === true,
      model: typeof s.model === "string" ? s.model : DEBRIEF_DEFAULTS.model,
      address: typeof s.address === "string" ? s.address : DEBRIEF_DEFAULTS.address,
    };
  } catch {
    return DEBRIEF_DEFAULTS;
  }
}

function stored(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** False when this browser keeps nothing (a private window, or storage turned off). */
export function saveDebriefSettings(next: DebriefSettings): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(CHANGED));
  return true;
}

function subscribe(changed: () => void) {
  window.addEventListener(CHANGED, changed);
  window.addEventListener("storage", changed);
  return () => {
    window.removeEventListener(CHANGED, changed);
    window.removeEventListener("storage", changed);
  };
}

let last: { raw: string | null; value: DebriefSettings } = { raw: null, value: DEBRIEF_DEFAULTS };
function snapshot(): DebriefSettings {
  const raw = stored();
  if (raw !== last.raw) last = { raw, value: parseDebriefSettings(raw) };
  return last.value;
}

/** The settings in this browser; the defaults (off) while the page loads. */
export const useDebriefSettings = (): DebriefSettings => useSyncExternalStore(subscribe, snapshot, () => DEBRIEF_DEFAULTS);
