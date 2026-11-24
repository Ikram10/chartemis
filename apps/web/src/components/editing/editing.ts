"use client";

/**
 * Shared by the draft editors (models, 3C-i; taxonomy, 3C-ii): what an action returns, the leave
 * guard, moving items in a list and moving focus after a render.
 */

import { useEffect } from "react";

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

/** "24 Nov 2026" from an ISO date. */
export const dateWords = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Warns before leaving with unsaved changes: closing or reloading the tab, links on the page, and the
 * browser's Back button (a copy of the current history entry is pushed, and Back lands on it first).
 */
export function useLeaveGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    window.history.pushState(window.history.state, "", window.location.href);
    const onPop = () => {
      if (window.confirm(UNSAVED)) {
        window.removeEventListener("popstate", onPop, true);
        window.history.back();
      } else {
        window.history.pushState(window.history.state, "", window.location.href);
      }
    };
    window.addEventListener("popstate", onPop, true);
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (!window.confirm(UNSAVED)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("popstate", onPop, true);
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);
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
