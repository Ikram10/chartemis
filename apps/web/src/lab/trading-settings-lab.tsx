"use client";

/**
 * The settings pages in the lab (3R-ii-a-2): Ikram's London/NY FX template as the saved settings, a
 * new user's empty settings, and a sample problem. The backend pretends to save, as the Models lab
 * does; one store per browser session, so edits carry from page to page.
 */
import { emptyTradingSettings, type TradingSettings } from "@chartemis/core";
import { useState, type ReactNode } from "react";
import { createSettingsStore, SettingsProvider, type SettingsBackend, type SettingsInit, type SettingsState } from "@/components/trading-settings/store";
import type { StoreApi } from "zustand";
import { LAB_INSTRUMENTS, LAB_SETTINGS } from "./trading-settings";

let rev = { settings: 1, instruments: 1 };
export const LAB_SETTINGS_BACKEND: SettingsBackend = {
  basePath: "/lab/settings",
  local: true,
  saveSettings: async () => {
    await new Promise((r) => setTimeout(r, 300));
    rev = { ...rev, settings: rev.settings + 1 };
    return { ok: true, rev: rev.settings };
  },
  saveInstruments: async () => {
    await new Promise((r) => setTimeout(r, 300));
    rev = { ...rev, instruments: rev.instruments + 1 };
    return { ok: true, rev: rev.instruments };
  },
};

const TEMPLATE = {
  key: "london-ny-fx",
  label: "London/NY FX",
  settings: LAB_SETTINGS,
  instruments: LAB_INSTRUMENTS,
};

export const labSettingsInit = (settings: TradingSettings, withInstruments = true): SettingsInit => ({
  settings,
  instruments: withInstruments ? LAB_INSTRUMENTS.map((i) => ({ ...i, archived: false })) : [],
  revs: { settings: 1, instruments: 1 },
  template: TEMPLATE,
});

let sessionStore: StoreApi<SettingsState> | null = null;
/** Ikram's settings, kept for the browser session. */
export const labSettingsStore = () => (sessionStore ??= createSettingsStore(labSettingsInit(LAB_SETTINGS), LAB_SETTINGS_BACKEND));

/** A sample problem: a session that overlaps London. */
export const PROBLEM_SETTINGS: TradingSettings = {
  ...LAB_SETTINGS,
  sessions: [
    ...LAB_SETTINGS.sessions,
    {
      id: "early-london",
      label: "Early London",
      start: 6 * 60 + 30,
      end: 7 * 60 + 30,
      entriesAllowed: true,
    },
  ],
};

export function LabSettingsProvider({ state = "saved", children }: { state?: "saved" | "empty" | "problem"; children: ReactNode }) {
  const [store] = useState(() =>
    state === "saved"
      ? labSettingsStore()
      : state === "empty"
        ? createSettingsStore(labSettingsInit(emptyTradingSettings("Europe/London"), false), LAB_SETTINGS_BACKEND)
        : createSettingsStore(labSettingsInit(PROBLEM_SETTINGS), LAB_SETTINGS_BACKEND),
  );
  return (
    <SettingsProvider store={store} backend={LAB_SETTINGS_BACKEND}>
      {children}
    </SettingsProvider>
  );
}
