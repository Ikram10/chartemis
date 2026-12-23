"use client";

/**
 * The settings pages in the real app (3R-ii-a-3): the same pages as the lab, saving through the
 * 0016 server actions. Risk, Sessions & windows, News and Instruments share one store, as in the
 * lab, so moving between them keeps one set of revs and never raises a false "changed in another
 * tab". The layout starts the read; each page's body waits for it behind its own skeleton.
 */
import { isValidTimeZone } from "@chartemis/core";
import { createContext, use, useContext, useRef, useSyncExternalStore, type ReactNode } from "react";
import type { StoreApi } from "zustand";
import { saveInstruments, saveTradingSettings } from "@/lib/settings/actions";
import { AppSettingsSkeleton } from "./skeleton";
import { createSettingsStore, SettingsProvider, type SettingsBackend, type SettingsInit, type SettingsState } from "./store";

const APP_BACKEND: SettingsBackend = {
  local: false,
  basePath: "/settings",
  saveSettings: (settings, rev) => saveTradingSettings(settings, rev),
  saveInstruments: (rows, rev) => saveInstruments(rows, rev),
};

interface Held {
  readonly store: StoreApi<SettingsState>;
  readonly id: number;
}
interface Shared {
  readonly data: Promise<SettingsInit>;
  readonly held: { current: Held | null };
}
const SharedContext = createContext<Shared | null>(null);

/** In the settings layout: the read, started once, and the one store the four pages share. */
export function AppSettingsRoot({ data, children }: { data: Promise<SettingsInit>; children: ReactNode }) {
  const held = useRef<Held | null>(null);
  return <SharedContext.Provider value={{ data, held }}>{children}</SharedContext.Provider>;
}

const isNewer = (fresh: SettingsInit["revs"], mine: SettingsInit["revs"]) => fresh.settings > mine.settings || fresh.instruments > mine.instruments;

/**
 * The store for this page. A newer read (the London/NY FX setup was applied on Models, say)
 * replaces it, but only while nothing here is unsaved; otherwise the next save names the conflict.
 */
function sharedStore(init: SettingsInit, shared: Shared): Held {
  const held = shared.held.current;
  if (held) {
    const state = held.store.getState();
    const clean = Object.values(state.status).every((s) => s === "saved") && Object.keys(state.editing).length === 0 && Object.keys(state.unread).length === 0;
    if (!(clean && isNewer(init.revs, state.currentRevs()))) return held;
  }
  const store = createSettingsStore(init, APP_BACKEND);
  // Nothing saved yet: start from the browser's own time zone (C3), not saved until a real change.
  // Only a zone the checks accept (an Area/Location name or UTC); otherwise the user picks one.
  if (typeof window !== "undefined") {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && isValidTimeZone(zone)) store.getState().adoptTimeZone(zone);
  }
  return (shared.held.current = { store, id: (held?.id ?? 0) + 1 });
}

const noop = () => () => {};

function Body({ shared, children }: { shared: Shared; children: ReactNode }) {
  const init = use(shared.data);
  const { store, id } = sharedStore(init, shared);
  // Before the first save the page waits for the browser (its time zone), rather than showing UTC
  // from the server and then switching.
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const ready = hydrated || store.getState().currentRevs().settings !== 0;
  if (!ready) return <AppSettingsSkeleton label="Loading your settings…" />;
  return (
    <SettingsProvider key={id} store={store} backend={APP_BACKEND}>
      {children}
    </SettingsProvider>
  );
}

/** A settings page's body: waits for the shared read, then gives the page the shared store. */
export function AppSettingsPage({ children }: { children: ReactNode }) {
  const shared = useContext(SharedContext);
  if (!shared) throw new Error("The settings pages need AppSettingsRoot (their layout)");
  return <Body shared={shared}>{children}</Body>;
}
