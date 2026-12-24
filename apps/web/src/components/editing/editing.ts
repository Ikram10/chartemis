"use client";

/**
 * Shared by the draft editors (models, 3C-i; taxonomy, 3C-ii): what an action returns, the leave
 * guard, moving items in a list and moving focus after a render.
 */

import { useEffect } from "react";
import { historyGuard } from "@/lib/history-guard";

/** What an action returns to an editor: done, or a message the user can act on. */
export type EditorResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

export const UNSAVED = "You have unsaved changes to this draft. Leave without saving?";

/** A copy of the list with one item moved. */
export function move<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/** Focus an element once the next render has put it on the page. */
export const focusSoon = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

/** The same for a new item's name: selected, so typing replaces the placeholder name. */
export const selectSoon = (id: string) =>
  requestAnimationFrame(() => {
    const field = document.getElementById(id);
    field?.focus();
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.select();
  });

/** "24 Nov 2026" from an ISO date. */
export const dateWords = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export interface LeaveGuardOptions {
  /** What the confirm asks. */
  readonly message?: string;
  /** Links that never ask (a flow's own steps). */
  readonly allow?: (href: string) => boolean;
  /**
   * Also guard the browser's Back button (off for a multi-step flow, whose steps are history entries).
   * "outside": Back and Forward ask only when they lead somewhere `allow` doesn't cover, for pages that share their edits.
   */
  readonly back?: boolean | "outside";
}

/** The browser's place in this tab's history; none in a browser without the Navigation API. */
interface HistoryPlace {
  readonly currentEntry: { readonly index: number } | null;
  addEventListener(type: "currententrychange", listener: (e: Event & { readonly navigationType: string | null }) => void): void;
  removeEventListener(type: "currententrychange", listener: (e: Event & { readonly navigationType: string | null }) => void): void;
}

/**
 * Asks before Back or Forward leads to a page outside this area. The address has already moved when the browser
 * says so, so staying means going back the same number of steps, before the app draws the other page.
 */
function guardHistory(message: string, inside: (href: string) => boolean): (() => void) | undefined {
  const place = (window as unknown as { navigation?: HistoryPlace }).navigation;
  if (!place?.currentEntry) return undefined;
  // Where this tab stands: a new page moves it, and so does Back or Forward once let through.
  let at = place.currentEntry.index;
  let returning = false;
  const onEntry = (e: Event & { readonly navigationType: string | null }) => {
    if (e.navigationType === "push") at = place.currentEntry?.index ?? at;
  };
  const onPop = (e: PopStateEvent) => {
    if (returning) {
      returning = false;
      e.stopImmediatePropagation();
      return;
    }
    const to = place.currentEntry?.index ?? at;
    const steps = at - to;
    if (!steps || inside(window.location.pathname) || window.confirm(message)) {
      at = to;
      return;
    }
    e.stopImmediatePropagation();
    returning = true;
    window.history.go(steps);
  };
  place.addEventListener("currententrychange", onEntry);
  historyGuard.ask = onPop;
  return () => {
    place.removeEventListener("currententrychange", onEntry);
    if (historyGuard.ask === onPop) historyGuard.ask = null;
  };
}

/**
 * Warns before leaving with unsaved changes: closing or reloading the tab, links on the page, and the
 * browser's Back button (a copy of the current history entry is pushed, and Back lands on it first).
 */
export function useLeaveGuard(dirty: boolean, { message = UNSAVED, allow, back = true }: LeaveGuardOptions = {}) {
  useEffect(() => {
    if (!dirty) return;
    const stopOutside = back === "outside" ? guardHistory(message, (href) => allow?.(href) ?? false) : undefined;
    if (back === true) window.history.pushState(window.history.state, "", window.location.href);
    const onPop = () => {
      if (window.confirm(message)) {
        window.removeEventListener("popstate", onPop, true);
        window.history.back();
      } else {
        window.history.pushState(window.history.state, "", window.location.href);
      }
    };
    if (back === true) window.addEventListener("popstate", onPop, true);
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (allow?.(a.getAttribute("href") ?? "")) return;
      if (!window.confirm(message)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      stopOutside?.();
      window.removeEventListener("popstate", onPop, true);
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
    // `allow` is read when the guard starts; callers pass a stable rule.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, message, back]);
}

/** Ctrl+S / Cmd+S runs `save` (the latest one, so it always sees the current draft). */
export function useSaveShortcut(saveRef: { readonly current: () => void | Promise<void> }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saveRef]);
}
