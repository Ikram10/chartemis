"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter, usePathname } from "next/navigation";
import { Fragment, Suspense, createContext, useContext, useEffect, useLayoutEffect, type ReactNode, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { DELETED, SaveCoordinator, noteSaves, type Ack, type DocConfig, type DocView } from "./save-coordinator";

// The root survives redirects. Only the signed-in layout connects its editors to these queues.
const RootSaves = createContext<SaveCoordinator | null>(null);
const LiveSaves = createContext<SaveCoordinator | null>(null);
function useCoordinator(): SaveCoordinator {
  const live = useContext(LiveSaves);
  const [c] = useState(() => live ?? (typeof window === "undefined" ? new SaveCoordinator() : noteSaves()));
  return c;
}

const SignOutNotice = createContext<() => void>(() => {});
const SIGN_OUT_CHANNEL = "chartemis-notebook-sign-out";

function LockedNotes({ coordinator }: { coordinator: SaveCoordinator }) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const verify = async () => {
    const version = coordinator.lockVersion;
    setChecking(true);
    setFailed(false);
    try {
      const response = await fetch("/auth/notebook-session", { cache: "no-store", redirect: "error" });
      if (!response.ok) throw new Error();
      const { id } = await response.json();
      if (typeof id !== "string" || !id) throw new Error();
      if (!coordinator.resumeVerified(id, version)) {
        if (coordinator.owner === null) window.location.reload();
        else setFailed(true);
      } else if (window.location.pathname === "/sign-in") {
        const href = coordinator.attention().find((v) => v.href)?.href;
        router.replace((href ?? "/notebook") as Route);
      }
    } catch {
      setFailed(true);
    } finally {
      setChecking(false);
    }
  };
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5">
      <h1 aria-live="assertive" className="type-page-title">Session locked</h1>
      <p className="type-body">Keep this tab open. Sign in to the same account in a new tab, then return here to recover your unsaved notes.</p>
      <p className="type-label text-muted-foreground">Closing or reloading this tab, or switching accounts, discards unsaved text.</p>
      <a className="type-body inline-flex min-h-11 items-center underline underline-offset-4" href="/sign-in" target="_blank" rel="noopener noreferrer">Open sign-in in a new tab</a>
      <Button disabled={checking} onClick={verify}>{checking ? "Checking account…" : "Check account and resume"}</Button>
      {failed ? <p role="alert" className="type-body">Couldn’t verify your account. Your notes are still locked.</p> : null}
    </main>
  );
}

export function LiveNoteSaves({ children }: { children: ReactNode }) {
  const c = useContext(RootSaves);
  return <LiveSaves.Provider value={c}>{children}</LiveSaves.Provider>;
}

// Keep the dynamic route read outside the static shell, and mounted even while locked.
function RedirectGuard({ coordinator }: { coordinator: SaveCoordinator }) {
  const pathname = usePathname();
  useLayoutEffect(() => {
    if (pathname === "/sign-in" && coordinator.hasOutstanding()) coordinator.lock();
  }, [coordinator, pathname]);
  return null;
}

export function NotebookSession({ children }: { children: ReactNode }) {
  const [c] = useState(() => new SaveCoordinator());
  const [signOutBlocked, setSignOutBlocked] = useState(false);
  const locked = useSyncExternalStore((listen) => c.subscribeAll(listen), () => c.locked, () => false);
  const ownerId = useSyncExternalStore((listen) => c.subscribeAll(listen), () => c.owner, () => null);
  useEffect(() => {
    if (!ownerId) return;
    const client = createClient();
    const checkOwner = (id?: string) => {
      if (!c.owner || c.owner === id) return;
      if (id || c.hasOutstanding()) c.lock();
      if (id) {
        c.setIdentity(null);
        window.location.reload();
      }
    };
    const { data } = client.auth.onAuthStateChange((_event, session) => checkOwner(session?.user.id));
    // Server-side sign-out in another tab can change cookies without a browser auth event.
    // These signals can lock the shell. Only the server verification above can unlock it.
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(SIGN_OUT_CHANNEL);
    if (channel) channel.onmessage = () => {
      if (c.owner && (c.hasOutstanding() || c.locked)) c.lock();
    };
    const onFocus = async () => {
      const owner = c.owner;
      if (!owner) return;
      const { data: { session }, error } = await client.auth.getSession();
      if (!error && owner === c.owner) checkOwner(session?.user.id);
    };
    const onNavigate = () => {
      if (c.hasOutstanding() && !c.locked) void onFocus();
    };
    // A proxy redirect can turn a client transition into a full document load.
    // Hold ordinary same-tab links until the session check finishes, then let the
    // original Link handle its own routing, scroll options and click handlers.
    let replaying = false;
    let attempt = 0;
    const onClick = async (event: MouseEvent) => {
      if (replaying || c.locked || !c.hasOutstanding() || event.defaultPrevented ||
          event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin ||
          (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      event.preventDefault();
      event.stopPropagation();
      const current = ++attempt;
      const { data: { session }, error } = await client.auth.getSession();
      if (current !== attempt || c.locked || c.owner !== ownerId || !link.isConnected) return;
      if (error) {
        if (c.hasOutstanding()) c.lock();
        return;
      }
      checkOwner(session?.user.id);
      if (c.locked || c.owner !== ownerId) return;
      replaying = true;
      try { link.click(); } finally { replaying = false; }
    };
    const unsubscribeFailure = c.subscribeFailure(onNavigate);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onNavigate);
    window.addEventListener("focus", onFocus);
    return () => {
      attempt++;
      unsubscribeFailure();
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onNavigate);
      data.subscription.unsubscribe();
      channel?.close();
      window.removeEventListener("focus", onFocus);
    };
  }, [c, ownerId]);
  return (
    <RootSaves.Provider value={c}>
      <Suspense fallback={null}><RedirectGuard coordinator={c} /></Suspense>
      <SignOutNotice.Provider value={() => setSignOutBlocked(true)}>
        {locked ? <LockedNotes coordinator={c} /> : children}
        <LiveSaves.Provider value={c}><SavedNotesHost signOutBlocked={signOutBlocked} dismiss={() => setSignOutBlocked(false)} /></LiveSaves.Provider>
      </SignOutNotice.Provider>
    </RootSaves.Provider>
  );
}

export function notifyNotebookSignOut() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(SIGN_OUT_CHANNEL);
  channel.postMessage("sign-out");
  channel.close();
}

export function useForgetDeletedNotes() {
  const c = useCoordinator();
  return (notes: readonly { id: string; trashedAt: string | null }[]) => {
    c.forgetDeleted(new Set(notes.filter((note) => note.trashedAt).map((note) => note.id)));
  };
}

export function useCanSignOut() {
  const c = useContext(LiveSaves);
  const showNotice = useContext(SignOutNotice);
  return () => {
    if (c?.hasOutstanding()) {
      showNotice();
      return false;
    }
    return true;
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
export function SavedNotesHost({ signOutBlocked = false, dismiss }: { signOutBlocked?: boolean; dismiss?: () => void }) {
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
  const orphaned = typeof window === "undefined" ? [] : c.attention().filter((v) =>
    signOutBlocked ? v.outstanding : v.mounted === 0 && (v.phase === "retry" || v.phase === "conflict" || v.phase === "refused"),
  );
  if (c.locked || (!signOutBlocked && !orphaned.length)) return null;
  return (
    <div role="alert" className="fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2 rounded-[12px] border border-hairline bg-surface p-4 shadow-lg max-sm:inset-x-4 max-sm:max-w-none">
      <p className="type-body text-warn font-medium">
        {signOutBlocked
          ? orphaned.length ? "Finish saving before signing out" : "You can sign out now"
          : orphaned.length === 1 ? "A note didn't save" : `${orphaned.length} notes didn't save`}
      </p>
      {orphaned.length ? <p className="type-label text-muted-foreground">Wait for saves to finish or open the note to resolve any changes.</p> : null}
      {signOutBlocked ? <Button variant="outline" size="sm" onClick={dismiss}>Dismiss</Button> : null}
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
                {v.message === DELETED ? "Save as a new note" : "Try again"}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
