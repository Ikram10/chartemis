"use client";

/**
 * Your trading settings (3R-ii-a): risk, sessions and windows, news, instruments. One settings
 * document and one instrument list, each saved whole with a `rev` (0016). A change applies at once
 * and saves after a short pause, but only while the settings pass core's checks: a problem is shown
 * beside its field and nothing is sent until it is fixed. Each page has its own Undo.
 *
 * The lab passes a backend that pretends to save, as the Models lab does.
 */
import { instrumentIssues, settingsIssues, type Instrument, type SettingsIssue, type TradingSettings } from "@chartemis/core";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createStore, useStore, type StoreApi } from "zustand";
import { useLeaveGuard } from "@/components/editing/editing";
import { uid } from "@/components/models-next/store";

export type SettingsScope = "risk" | "sessions" | "news" | "instruments";
export type SaveStatus = "saved" | "saving" | "invalid" | "failed" | "conflict";
export type SaveResult =
  | { readonly ok: true; readonly rev: number }
  | {
      readonly ok: false;
      readonly conflict: boolean;
      readonly message: string;
    };

export interface InstrumentRow extends Instrument {
  readonly archived: boolean;
}

export interface SettingsBackend {
  /** The lab: nothing leaves the browser. */
  readonly local: boolean;
  /** Where the settings pages live ("/lab/settings" or "/settings"), for links between them. */
  readonly basePath: string;
  /** A query kept on links between the settings pages (a lab scenario that spans pages). */
  readonly linkQuery?: string;
  saveSettings(settings: TradingSettings, rev: number): Promise<SaveResult>;
  saveInstruments(rows: readonly InstrumentRow[], rev: number): Promise<SaveResult>;
}

/** A template the pages can start from. */
export interface SettingsTemplate {
  readonly key: string;
  readonly label: string;
  readonly settings: TradingSettings;
  readonly instruments: readonly Instrument[];
}

export interface SettingsInit {
  readonly settings: TradingSettings;
  readonly instruments: readonly InstrumentRow[];
  readonly revs: { readonly settings: number; readonly instruments: number };
  readonly template: SettingsTemplate | null;
}

type Doc = "settings" | "instruments";
const docOf = (scope: SettingsScope): Doc => (scope === "instruments" ? "instruments" : "settings");

/**
 * The part of the settings each page edits. The sessions page also holds News' late-release rule,
 * since removing or changing a session can turn it off, and Undo must bring it back.
 */
type Slice =
  | (Partial<Omit<TradingSettings, "news">> & { readonly news?: TradingSettings["news"]; readonly lateRelease?: TradingSettings["news"]["lateRelease"] })
  | { readonly instruments: readonly InstrumentRow[] };
function sliceOf(scope: SettingsScope, s: TradingSettings, instruments: readonly InstrumentRow[]): Slice {
  if (scope === "risk") return { risk: s.risk };
  if (scope === "sessions")
    return {
      timeZone: s.timeZone,
      anchorZone: s.anchorZone,
      sessions: s.sessions,
      executionWindows: s.executionWindows,
      lateRelease: s.news.lateRelease,
    };
  if (scope === "news") return { news: s.news };
  return { instruments };
}

/** Which page a problem belongs to, from its field. */
export function pageOf(field: string): SettingsScope {
  if (field.startsWith("risk.")) return "risk";
  if (field.startsWith("news")) return "news";
  if (field.startsWith("instrument")) return "instruments";
  return "sessions";
}

export const PAGE_LABELS: Readonly<Record<SettingsScope, string>> = { risk: "Risk", sessions: "Sessions & windows", news: "News", instruments: "Instruments" };

/**
 * A late-release rule that no longer fits the sessions (one of its sessions is gone, the blocked
 * one no longer allows entries, or it starts first) is turned off rather than left to block saving.
 */
function fitLateRelease(s: TradingSettings): { settings: TradingSettings; cleared: boolean } {
  const late = s.news.lateRelease;
  if (!late) return { settings: s, cleared: false };
  const from = s.sessions.find((x) => x.id === late.fromSessionId);
  const blocks = s.sessions.find((x) => x.id === late.blocksSessionId);
  if (from && blocks && blocks.entriesAllowed && blocks.start >= from.start) return { settings: s, cleared: false };
  return { settings: { ...s, news: { ...s.news, lateRelease: null } }, cleared: true };
}

export interface SettingsState {
  readonly settings: TradingSettings;
  readonly instruments: readonly InstrumentRow[];
  readonly template: SettingsTemplate | null;
  readonly status: Readonly<Record<Doc, SaveStatus>>;
  readonly problem: Readonly<Record<Doc, string>>;
  readonly undo: Readonly<Record<SettingsScope, readonly { readonly before: Slice; readonly label: string }[]>>;
  readonly announcement: string;
  /** Fields with a typed value not yet committed: the status says "Editing…" meanwhile. */
  readonly editing: Readonly<Record<string, true>>;
  setEditing(field: string, on: boolean): void;
  /** Fields holding text that can't be read, by field: nothing of it is saved, and the page says so. */
  readonly unread: Readonly<Record<string, true>>;
  setUnread(field: string, on: boolean): void;
  /** Change the settings (risk, sessions or news page). */
  change(scope: Exclude<SettingsScope, "instruments">, recipe: (s: TradingSettings) => TradingSettings, label: string): void;
  changeInstruments(recipe: (rows: readonly InstrumentRow[]) => readonly InstrumentRow[], label: string): void;
  /** Replace this page's part with the template's (it can be undone). */
  applyTemplate(scope: SettingsScope): void;
  undoLast(scope: SettingsScope): void;
  /**
   * Before the first save, the settings take the browser's time zone (C3). It is not an edit: no
   * Undo and no save, and the first real change saves it with everything else.
   */
  adoptTimeZone(zone: string): void;
  /** The revs this store last saved or loaded (the real app compares them with a fresh read). */
  currentRevs(): { readonly settings: number; readonly instruments: number };
  retry(doc: Doc): void;
  setStatus(doc: Doc, status: SaveStatus): void;
}

/**
 * The template's part for a page. Instruments merge: yours that the template has are updated (same
 * id, matched by symbol), the template's others are added, and yours it lacks are archived, never
 * deleted (trades will point at them). News keeps a late-release rule only when its sessions exist.
 */
function templateSlice(scope: SettingsScope, t: SettingsTemplate, current: TradingSettings, rows: readonly InstrumentRow[]): Slice {
  if (scope === "instruments") {
    const key = (sym: string) => sym.toUpperCase();
    const byTemplate = new Map(t.instruments.map((i) => [key(i.symbol), i]));
    const mine = rows.map((r) => {
      const ti = byTemplate.get(key(r.symbol));
      // Your own spec and costs stay unless the template names them (V1.2 P0-2, P0-3).
      return ti ? { ...r, ...ti, id: r.id, archived: false } : { ...r, archived: true };
    });
    const have = new Set(rows.map((r) => key(r.symbol)));
    // A new id for each added row: the template's ids are its symbols, and a saved row's id is a uuid.
    const added = t.instruments.filter((i) => !have.has(key(i.symbol))).map((i) => ({ ...i, id: uid(), archived: false }));
    // The template's order first, then the archived rows.
    const order = (r: InstrumentRow) => (r.archived ? 1e6 : t.instruments.findIndex((i) => key(i.symbol) === key(r.symbol)));
    return { instruments: [...mine, ...added].sort((a, b) => order(a) - order(b)) };
  }
  if (scope === "news") {
    const late = t.settings.news.lateRelease;
    const have = (id: string) => current.sessions.some((s) => s.id === id);
    return {
      news: {
        ...t.settings.news,
        lateRelease: late && have(late.fromSessionId) && have(late.blocksSessionId) ? late : null,
      },
    };
  }
  // Sessions: the template's clock and sessions; the late-release rule is fitted after.
  const { lateRelease: _late, ...clock } = sliceOf(scope, t.settings, []) as Record<string, unknown>;
  void _late;
  return clock as Slice;
}

export function createSettingsStore(init: SettingsInit, backend: SettingsBackend): StoreApi<SettingsState> {
  const revs = { ...init.revs };
  const timers: Partial<Record<Doc, ReturnType<typeof setTimeout>>> = {};
  const sending: Record<Doc, boolean> = { settings: false, instruments: false };
  const again: Record<Doc, boolean> = { settings: false, instruments: false };

  return createStore<SettingsState>((set, get) => {
    const issuesOf = (doc: Doc) => (doc === "settings" ? settingsIssues(get().settings) : instrumentIssues(get().instruments.filter((i) => !i.archived)));

    const send = async (doc: Doc) => {
      if (sending[doc]) {
        again[doc] = true;
        return;
      }
      if (get().status[doc] === "conflict") return;
      if (issuesOf(doc).length) {
        set((s) => ({ status: { ...s.status, [doc]: "invalid" } }));
        return;
      }
      sending[doc] = true;
      set((s) => ({ status: { ...s.status, [doc]: "saving" } }));
      let result: SaveResult;
      try {
        result =
          doc === "settings" ? await backend.saveSettings(get().settings, revs.settings) : await backend.saveInstruments(get().instruments, revs.instruments);
      } catch {
        result = {
          ok: false,
          conflict: false,
          message: "That didn't save. Check your connection and try again.",
        };
      }
      sending[doc] = false;
      if (result.ok) {
        revs[doc] = result.rev;
        if (again[doc]) {
          again[doc] = false;
          void send(doc);
        } else set((s) => ({ status: { ...s.status, [doc]: "saved" } }));
      } else {
        const failed = result;
        set((s) => ({
          status: {
            ...s.status,
            [doc]: failed.conflict ? "conflict" : "failed",
          },
          problem: { ...s.problem, [doc]: failed.message },
        }));
      }
    };

    /** Saves after a short pause, so typing a number sends one save. */
    const schedule = (doc: Doc) => {
      clearTimeout(timers[doc]);
      set((s) => ({
        status: {
          ...s.status,
          [doc]: issuesOf(doc).length ? "invalid" : s.status[doc] === "conflict" ? "conflict" : "saving",
        },
      }));
      timers[doc] = setTimeout(() => void send(doc), 600);
    };

    const remember = (scope: SettingsScope, label: string) => {
      const { settings, instruments, undo } = get();
      set({
        undo: {
          ...undo,
          [scope]: [...undo[scope], { before: sliceOf(scope, settings, instruments), label }].slice(-50),
        },
      });
    };

    const restore = (slice: Slice) => {
      if ("instruments" in slice) {
        set({ instruments: slice.instruments as readonly InstrumentRow[] });
        return;
      }
      const { lateRelease, ...rest } = slice;
      set((s) => ({
        settings: { ...s.settings, ...rest, news: lateRelease !== undefined ? { ...(rest.news ?? s.settings.news), lateRelease } : (rest.news ?? s.settings.news) },
      }));
    };

    /** After a sessions change, turn off a late-release rule that no longer fits, and say so. */
    const fit = (label: string) => {
      const { settings, cleared } = fitLateRelease(get().settings);
      if (!cleared) return label;
      set({ settings });
      return `${label} The late-release rule on News no longer fits your sessions, so it is off.`;
    };

    return {
      settings: init.settings,
      instruments: init.instruments,
      template: init.template,
      // Settings that already have a problem (a sample in the lab) can't be saved until it is fixed.
      status: {
        settings: settingsIssues(init.settings).length ? "invalid" : "saved",
        instruments: instrumentIssues(init.instruments.filter((i) => !i.archived)).length ? "invalid" : "saved",
      },
      problem: { settings: "", instruments: "" },
      undo: { risk: [], sessions: [], news: [], instruments: [] },
      announcement: "",
      editing: {},
      unread: {},

      setEditing(field, on) {
        const has = !!get().editing[field];
        if (has === on) return;
        set((s) => {
          const next = { ...s.editing };
          if (on) next[field] = true;
          else delete next[field];
          return { editing: next };
        });
      },

      setUnread(field, on) {
        if (!!get().unread[field] === on) return;
        set((s) => {
          const next = { ...s.unread };
          if (on) next[field] = true;
          else delete next[field];
          return { unread: next };
        });
      },

      change(scope, recipe, label) {
        if (get().status.settings === "conflict") return;
        remember(scope, label);
        set((s) => ({ settings: recipe(s.settings) }));
        set({ announcement: scope === "sessions" ? fit(label) : label });
        schedule("settings");
      },

      changeInstruments(recipe, label) {
        if (get().status.instruments === "conflict") return;
        remember("instruments", label);
        set((s) => ({
          instruments: recipe(s.instruments),
          announcement: label,
        }));
        schedule("instruments");
      },

      applyTemplate(scope) {
        const t = get().template;
        if (!t || get().status[docOf(scope)] === "conflict") return;
        const next = templateSlice(scope, t, get().settings, get().instruments);
        const now = sliceOf(scope, get().settings, get().instruments);
        // Already the template's: nothing to do, and no Undo entry.
        if (Object.entries(next).every(([k, v]) => JSON.stringify(v) === JSON.stringify((now as Record<string, unknown>)[k]))) {
          set({ announcement: `Already the ${t.label} template.` });
          return;
        }
        const label = `Started from the ${t.label} template.`;
        remember(scope, label);
        restore(next);
        set({ announcement: scope === "sessions" ? fit(label) : label });
        schedule(docOf(scope));
      },

      undoLast(scope) {
        const stack = get().undo[scope];
        const last = stack[stack.length - 1];
        if (!last || get().status[docOf(scope)] === "conflict") return;
        restore(last.before);
        set((s) => ({
          undo: { ...s.undo, [scope]: stack.slice(0, -1) },
          announcement: `Undone: ${last.label}`,
        }));
        schedule(docOf(scope));
      },

      adoptTimeZone(zone) {
        if (revs.settings !== 0 || get().settings.timeZone === zone) return;
        set((s) => ({ settings: { ...s.settings, timeZone: zone } }));
      },

      currentRevs() {
        return { ...revs };
      },

      retry(doc) {
        set((s) => ({ status: { ...s.status, [doc]: "saving" } }));
        void send(doc);
      },

      setStatus(doc, status) {
        set((s) => ({ status: { ...s.status, [doc]: status } }));
      },
    };
  });
}

const SettingsContext = createContext<{
  store: StoreApi<SettingsState>;
  backend: SettingsBackend;
} | null>(null);

/** Gives the settings pages their store. The lab passes one store for the session. */
export function SettingsProvider({
  store,
  init,
  backend,
  children,
}: {
  store?: StoreApi<SettingsState>;
  init?: SettingsInit;
  backend: SettingsBackend;
  children: ReactNode;
}) {
  const [value] = useState(() => ({
    store: store ?? createSettingsStore(init!, backend),
    backend,
  }));
  // Leaving while a change is still saving, or didn't save, asks first (the app only).
  useEffect(() => {
    if (backend.local) return;
    const onLeave = (e: BeforeUnloadEvent) => {
      const s = value.store.getState();
      if (Object.values(s.status).some((x) => x !== "saved") || Object.keys(s.unread).length || Object.keys(s.editing).length) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [backend.local, value.store]);
  // Moving between these four pages keeps every edit; anything else drops one that didn't save.
  const unsaved = useStore(value.store, (s) => Object.values(s.status).some((x) => x === "failed" || x === "conflict" || x === "invalid"));
  // A time that can't be read is only on its own page, so leaving that page drops it too.
  const unread = useStore(value.store, (s) => Object.keys(s.unread).length > 0);
  // So is a field still being typed in: Back and Forward leave without the blur that would save it (Codex, PR 271).
  const typing = useStore(value.store, (s) => Object.keys(s.editing).length > 0);
  useLeaveGuard((unsaved || unread || typing) && !backend.local, {
    message: unread
      ? "A time on this page can't be read, so it isn't saved. Leave without it?"
      : typing
        ? "The field you're typing in isn't saved yet. Leave without it?"
        : "A settings change isn't saved. Leave without it?",
    allow: (href) => (!unread && !typing && ["risk", "sessions", "news", "instruments"].some((p) => href.split(/[?#]/)[0] === `${backend.basePath}/${p}`)) || href.startsWith("#"),
    back: "outside",
  });
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

function useCtx() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("Settings pages need a SettingsProvider");
  return ctx;
}

export function useSettings<T>(select: (s: SettingsState) => T): T {
  return useStore(useCtx().store, select);
}
export const useSettingsBackend = () => useCtx().backend;

/** Core's checks on the settings and the instruments, with the field each problem belongs to. */
export function useIssues(): {
  settings: readonly SettingsIssue[];
  instruments: readonly SettingsIssue[];
} {
  const settings = useSettings((s) => s.settings);
  const instruments = useSettings((s) => s.instruments);
  return useMemo(
    () => ({
      settings: settingsIssues(settings),
      instruments: instrumentIssues(instruments.filter((i) => !i.archived)),
    }),
    [settings, instruments],
  );
}

export const issueFor = (issues: readonly SettingsIssue[], field: string) => issues.filter((i) => i.field === field).map((i) => i.message);
