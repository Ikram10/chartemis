"use client";

/**
 * S4 Settings → Risk preview: deterministic save states for the lab (proposal "Preview boundary"
 * step 4). Each scenario has its own store and backend, so ordinary lab navigation keeps the shared
 * session store, and every state comes from the real store transitions, never a forced label.
 * Fixture data only; nothing leaves the browser.
 */
import type { ReactNode } from "react";
import { useState } from "react";
import type { StoreApi } from "zustand";
import { createSettingsStore, SettingsProvider, type SaveResult, type SettingsBackend, type SettingsState } from "@/components/trading-settings/store";
import type { RiskScenario } from "./risk-scenario-data";
import { LAB_SETTINGS } from "./trading-settings";
import { labSettingsInit, PROBLEM_SETTINGS } from "./trading-settings-lab";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function backendFor(scenario: RiskScenario): SettingsBackend {
  let rev = { settings: 1, instruments: 1 };
  let attempts = 0;
  const ok = async (doc: "settings" | "instruments", ms: number): Promise<SaveResult> => {
    await wait(ms);
    rev = { ...rev, [doc]: rev[doc] + 1 };
    return { ok: true, rev: rev[doc] };
  };
  const saveSettings = async (): Promise<SaveResult> => {
    attempts += 1;
    if (scenario === "slow") return ok("settings", 4000);
    // The first save fails; Retry sends the same edit and it saves.
    if (scenario === "failed" && attempts === 1) {
      await wait(300);
      return { ok: false, conflict: false, message: "The connection dropped before the save finished." };
    }
    if (scenario === "conflict") {
      await wait(300);
      return { ok: false, conflict: true, message: "Your settings were changed in another tab." };
    }
    return ok("settings", 300);
  };
  return {
    basePath: "/lab/settings",
    // The invalid-elsewhere scenario spans Risk and Sessions & windows, so links keep it.
    linkQuery: scenario === "elsewhere" ? "?design=premium&scenario=elsewhere" : undefined,
    local: true,
    saveSettings,
    saveInstruments: () => ok("instruments", 300),
  };
}

// The cross-page scenario keeps one store for the browser session, so fixing Sessions and coming back
// keeps the Risk edits. The others start fresh on each visit.
let elsewhereStore: { store: StoreApi<SettingsState>; backend: SettingsBackend } | null = null;

function scenarioStore(scenario: RiskScenario) {
  if (scenario === "elsewhere") {
    if (!elsewhereStore) {
      const backend = backendFor(scenario);
      elsewhereStore = { store: createSettingsStore(labSettingsInit(PROBLEM_SETTINGS), backend), backend };
    }
    return elsewhereStore;
  }
  const backend = backendFor(scenario);
  return { store: createSettingsStore(labSettingsInit(LAB_SETTINGS), backend), backend };
}

export function LabRiskScenarioProvider({ scenario, children }: { scenario: RiskScenario; children: ReactNode }) {
  const [{ store, backend }] = useState(() => scenarioStore(scenario));
  return (
    <SettingsProvider store={store} backend={backend}>
      {children}
    </SettingsProvider>
  );
}
