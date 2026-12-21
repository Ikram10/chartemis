"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SaveCoordinator, noteSaves, type Ack, type DocConfig, type DocView } from "./save-coordinator";

/** The tab's coordinator in the browser; a throwaway one while rendering on the server. */
function useCoordinator(): SaveCoordinator {
  const [c] = useState(() => (typeof window === "undefined" ? new SaveCoordinator() : noteSaves()));
  return c;
}

/**
 * One document's save queue, kept by the tab's coordinator (it outlives this component). Opening
 * it again (coming back to the note) keeps any local text; the page's loaded id and rev are checked
 * against it, never adopted over it.
 */
export function useSavedDoc<D>(key: string, loaded: Ack, cfg: DocConfig<D>) {
  const c = useCoordinator();
  // The config reads the newest actions and labels, so the coordinator can keep it after unmount.
  const latest = useRef(cfg);
  useEffect(() => {
    latest.current = cfg;
  });
  const reconciles = Boolean(cfg.reconcile);
  const merges = Boolean(cfg.merge);
  const { href, label } = cfg;
  // Until the effect below opens it, a new document reads as just loaded (nothing is stored while rendering).
  const [fresh] = useState<DocView<D>>(() => ({
    key,
    phase: "idle",
    message: null,
    ack: loaded,
    persisted: loaded.id !== null && loaded.rev > 0,
    local: null,
    existing: null,
    serverRev: null,
    remote: 0,
    outstanding: false,
    href: href ?? null,
    label: label ?? null,
    mounted: 0,
  }));
  const view = useSyncExternalStore(
    (l) => c.subscribe(key, l),
    () => c.view<D>(key) ?? fresh,
    () => fresh,
  );
  useEffect(() => {
    const stable: DocConfig<D> = {
      send: (ack, draft) => latest.current.send(ack, draft),
      ...(reconciles ? { reconcile: () => latest.current.reconcile!() } : {}),
      ...(merges ? { merge: (x: D, y: D) => latest.current.merge!(x, y) } : {}),
      href,
      label,
    };
    c.open(key, { id: loaded.id, rev: loaded.rev }, stable);
  }, [c, key, loaded.id, loaded.rev, reconciles, merges, href, label]);
  useEffect(() => c.attach(key), [c, key]);
  // Leaving the page with unsaved text asks first (also where no host is mounted, as in the lab).
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (c.hasOutstanding()) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [c]);
  return {
    view: view as DocView<D>,
    edit: (draft: D) => c.edit(key, draft),
    flush: () => c.flush(key),
    retry: () => c.retry(key),
    discard: () => c.discard(key),
    keepLocal: () => c.keepLocal(key),
    mutate: c.mutate.bind(c, key),
    forget: () => c.forget(key),
  };
}

/**
 * A document's queue for its menus (Favorite, Trash, Restore, Delete) where no editor is open, such
 * as a trashed note. An open editor's config is kept.
 */
export function useDocActions(key: string, loaded: Ack) {
  const c = useCoordinator();
  useEffect(() => {
    if (!c.view(key)) c.open(key, loaded, { send: async () => ({ ok: false, message: "This note can't be edited here." }) });
    else c.hydrate(key, loaded);
  }, [c, key, loaded.id, loaded.rev]); // eslint-disable-line react-hooks/exhaustive-deps -- loaded by value
  const view = useSyncExternalStore(
    (l) => c.subscribe(key, l),
    () => c.view(key),
    () => null,
  );
  const ensure = () => {
    if (!c.view(key)) c.open(key, loaded, { send: async () => ({ ok: false, message: "This note can't be edited here." }) });
  };
  return {
    view,
    mutate: (run: Parameters<SaveCoordinator["mutate"]>[1], opts?: Parameters<SaveCoordinator["mutate"]>[2]) => (ensure(), c.mutate(key, run, opts)),
    forget: () => c.forget(key),
  };
}

/** Read one document's state (null until something opens it). */
export function useDocView(key: string) {
  const c = useCoordinator();
  return useSyncExternalStore(
    (l) => c.subscribe(key, l),
    () => c.view(key),
    () => null,
  );
}

/** Bind the tab's saves to the signed-in user: another user's arrival drops them unseen. */
export function SaveIdentity({ userId }: { userId: string }) {
  useEffect(() => {
    noteSaves().setIdentity(userId);
  }, [userId]);
  return null;
}

/**
 * The signed-in shell's notice for a note that didn't save after its editor went away (the trader
 * opened another page), and the leave-page warning while anything is still on its way.
 */
export function SavedNotesHost() {
  const c = useCoordinator();
  const [, rerender] = useState(0);
  useEffect(() => c.subscribeAll(() => rerender((n) => n + 1)), [c]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (c.hasOutstanding()) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [c]);
  const orphaned = typeof window === "undefined" ? [] : c.attention().filter((v) => v.mounted === 0 && (v.phase === "retry" || v.phase === "conflict" || v.phase === "refused"));
  if (!orphaned.length) return null;
  return (
    <div role="alert" className="fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2 rounded-[12px] border border-hairline bg-surface p-4 shadow-lg max-sm:inset-x-4 max-sm:max-w-none">
      <p className="type-body text-warn font-medium">
        {orphaned.length === 1 ? "A note didn't save" : `${orphaned.length} notes didn't save`}
      </p>
      <p className="type-label text-muted-foreground">Your text is kept in this tab. Open the note to save it or choose a version.</p>
      <ul className="flex flex-col gap-1">
        {orphaned.map((v) => (
          <li key={v.key} className="flex flex-wrap items-center gap-2">
            {v.href ? (
              <Link href={v.href as Route} className="type-label rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 max-sm:content-center">
                Open {v.label ?? "the note"}
              </Link>
            ) : (
              <span className="type-label">{v.label ?? "A note"}</span>
            )}
            {v.phase === "retry" ? (
              <button type="button" onClick={() => c.retry(v.key)} className="type-label rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11">
                Try again
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
