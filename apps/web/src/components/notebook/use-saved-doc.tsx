"use client";

import type { Route } from "next";
import Link from "next/link";
import { Fragment, createContext, useContext, useEffect, useLayoutEffect, type ReactNode, useRef, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { SaveCoordinator, noteSaves, type Ack, type DocConfig, type DocView } from "./save-coordinator";

// A signed-in layout owns its queues. Fixture editors use a separate tab-local instance.
const LiveSaves = createContext<SaveCoordinator | null>(null);
function useCoordinator(): SaveCoordinator {
  const live = useContext(LiveSaves);
  const [c] = useState(() => live ?? (typeof window === "undefined" ? new SaveCoordinator() : noteSaves()));
  return c;
}

export function LiveNoteSaves({ children }: { children: ReactNode }) {
  const [c] = useState(() => new SaveCoordinator());
  useEffect(() => {
    const client = createClient();
    const checkOwner = (id: string | undefined) => {
      if (c.owner && c.owner !== id) {
        c.setIdentity(null);
        window.location.reload();
      }
    };
    const { data } = client.auth.onAuthStateChange((_event, session) => checkOwner(session?.user.id));
    // Server-side sign-in in a different tab can change cookies without a browser auth event.
    // This is an invalidation signal only. Server actions still verify the bound owner.
    const onFocus = async () => {
      const owner = c.owner;
      if (!owner) return;
      const { data: { session }, error } = await client.auth.getSession();
      if (!error && owner === c.owner) checkOwner(session?.user.id);
    };
    window.addEventListener("focus", onFocus);
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener("focus", onFocus);
    };
  }, [c]);
  return (
    <LiveSaves.Provider value={c}>
      {children}
      <SavedNotesHost />
    </LiveSaves.Provider>
  );
}

export function useCanSignOut() {
  const c = useContext(LiveSaves);
  return () => {
    if (!c?.hasOutstanding()) return true;
    c.flushAll();
    window.alert("Wait for your notes to save or resolve unsaved changes before signing out.");
    return false;
  };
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
    saved: null,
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
      snapshot: latest.current.snapshot,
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
    discard: () => c.discard(key, loaded, cfg.snapshot),
    restore: c.restore.bind(c, key),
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
    else if (loaded.trashed) c.hydrate(key, loaded);
  }, [c, key, loaded.id, loaded.rev, loaded.trashed]); // eslint-disable-line react-hooks/exhaustive-deps -- loaded by value
  const view = useSyncExternalStore(
    (l) => c.subscribe(key, l),
    () => c.view(key),
    () => null,
  );
  useEffect(() => loaded.trashed ? c.attach(key) : undefined, [c, key, loaded.trashed]);
  const ensure = () => {
    if (!c.view(key)) c.open(key, loaded, { send: async () => ({ ok: false, message: "This note can't be edited here." }) });
  };
  return {
    view,
    discard: (snapshot: unknown) => c.discard(key, loaded, snapshot),
    restore: c.restore.bind(c, key),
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
export function SaveIdentity({ userId, children }: { userId: string; children: ReactNode }) {
  const c = useCoordinator();
  const ready = useSyncExternalStore(
    (listener) => c.subscribeAll(listener),
    // A fresh layout has no private state. Mount immediately so the trade page can
    // measure and scroll to its evidence section on the first commit.
    () => c.owner === null || c.owner === userId,
    () => true,
  );
  useLayoutEffect(() => {
    c.setIdentity(userId);
  }, [c, userId]);
  return ready ? <Fragment key={userId}>{children}</Fragment> : null;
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
