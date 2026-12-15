"use client";

import { useEffect, useRef } from "react";
import { deleteGradingDraft, draftStatus, saveGradingDraft } from "@/lib/grading/draft-actions";
import { draftKey, settledCarried, type ServerDraft } from "@/lib/grading/server-drafts";
import { carriedDrafts, dropStoredDrafts, type GradingSource, type GradingStore } from "@/lib/grading/engine";

const DEBOUNCE_MS = 1200;
/** Pushes that failed while online are tried again this many times (about two minutes in all). */
export const RETRY_LIMIT = 6;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The wait before retry `attempt` (1, 2, …): 2 s, doubling, at most a minute (#200 review). */
export function retryDelay(attempt: number): number {
  return Math.min(60_000, 2_000 * 2 ** Math.max(0, attempt - 1));
}

/** This browser's stored drafts, for pruning those settled on another device. */
export interface StoredDraftsRef {
  readonly key: string;
  readonly trades: GradingSource["trades"];
}

/**
 * Keeps this browser's grading drafts on the server (0038; Q137 reopened by the Codex trader review):
 * on load the browser's copy is reconciled with the server's, then each draft is pushed a moment after
 * its last change, on the rev it was last synced at. A stale rev comes back as a conflict, which the
 * panel asks about (`DraftConflictNote`); nothing is pushed for that trade until it is answered.
 * A draft dropped here (Discard) is dropped on the server; a saved grade ends it there through 0038's trigger.
 */
export function useDraftSync(useGrading: GradingStore, serverDrafts: Readonly<Record<string, ServerDraft>> | null, stored?: StoredDraftsRef, serverSync = true) {
  // Reconciled once per mount: a refreshed page brings a new object, possibly older than a push in flight.
  const first = useRef(serverDrafts);
  const storedRef = useRef(stored);
  const syncRef = useRef(serverSync);
  useEffect(() => {
    // Other tabs' writes to these trades' drafts are followed while the page is mounted (#205 review).
    const unwatch = useGrading.watchStorage?.();
    // Backtest pages keep drafts in this browser only: server sync covers live trades (#205 review).
    const stop = syncRef.current ? startDraftSync(useGrading, first.current, storedRef.current) : (void useGrading.persist?.rehydrate(), undefined);
    return () => {
      unwatch?.();
      stop?.();
    };
  }, [useGrading]);
}

/**
 * The sync itself, outside React so it can be tested with fake timers. Returns the cleanup.
 * A push that fails while online (the server or the network, not a refusal) is tried again after
 * `retryDelay`, up to `RETRY_LIMIT` times; a new edit, coming back online or returning to the tab starts the count again.
 */
export function startDraftSync(useGrading: GradingStore, server: Readonly<Record<string, ServerDraft>> | null, stored?: StoredDraftsRef): () => void {
  let live = true;
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Failed pushes in a row, per trade, while online. */
  const failures = new Map<string, number>();
  /** The draft each trade last matched on the server, so an unchanged draft is never sent again. */
  const sent = new Map<string, string>();
  const pushing = new Set<string>();
  /** The newest rev this tab's own pushes got back from the server, per trade. */
  const serverRev = new Map<string, number>();
  let unsubscribe: (() => void) | undefined;

  const push = async (slug: string) => {
    timers.delete(slug);
    const s = useGrading.getState();
    const draft = s.drafts[slug];
    if (!draft || s.conflicts[slug] || !navigator.onLine) return;
    if (pushing.has(slug)) return schedule(slug);
    const key = draftKey(draft);
    if (sent.get(slug) === key) return;
    const savedBefore = s.saved[slug];
    const adoptedBefore = s.adopted[slug];
    pushing.add(slug);
    // The network can disappear while a server action is in flight. Keep the browser copy.
    const result = await saveGradingDraft(slug, s.draftRevs[slug] ?? 0, draft).catch(() => null);
    pushing.delete(slug);
    if (!live) return;
    if (!result || (!result.ok && "message" in result)) {
      // Offline: the online listener sends it. A refusal won't pass as it is: it waits for the next change.
      if (!navigator.onLine || (result && !result.retry)) return;
      // A newer edit, reconnect or tab return scheduled its own push while this one was in flight: that
      // one stands, and this stale failure charges nothing (#205 review).
      if (timers.has(slug)) return;
      const attempt = (failures.get(slug) ?? 0) + 1;
      if (attempt > RETRY_LIMIT) return;
      failures.set(slug, attempt);
      return schedule(slug, retryDelay(attempt));
    }
    if (!timers.has(slug)) failures.delete(slug);
    const now = useGrading.getState();
    if (result.ok) serverRev.set(slug, result.rev);
    // Graded while the push was in flight: the trigger ran first, so end the draft this push just wrote.
    if (now.saved[slug] !== savedBefore) {
      if (result.ok) void deleteGradingDraft(slug, result.rev).catch(() => {});
      return;
    }
    // Discarded while in flight: end it on this push's rev, through the same guard as any discard, so a
    // discard refused by another tab's newer draft never deletes the server copy (#205 review).
    if (!now.drafts[slug]) {
      if (result.ok) discardOnServer(slug, result.rev);
      return;
    }
    // Replaced by another tab's copy while in flight: this rev and answer belong to the body sent, not to
    // that copy, which its own tab pushes on its own rev (#205 review).
    if (now.adopted[slug] !== adoptedBefore) return;
    if (result.ok) {
      sent.set(slug, key);
      now.setDraftRev(slug, result.rev);
      // Edited again while saving: send the newer draft on the new rev.
      if (draftKey(now.drafts[slug]) !== key) schedule(slug);
    } else if ("conflict" in result) {
      if (result.conflict.theirs && draftKey(result.conflict.theirs) === draftKey(now.drafts[slug])) {
        sent.set(slug, draftKey(now.drafts[slug]));
        now.setDraftRev(slug, result.conflict.rev);
      } else now.setConflict(slug, result.conflict);
    }
  };
  // Checked after the write the discard caused: if that write was refused because another tab stored a
  // newer draft (a local conflict raised, or storage still holding one), the server copy is left for
  // that tab's push. Deleting it would let reload reconciliation drop the newer browser copy (#205 review).
  const discardOnServer = (slug: string, rev: number) => {
    queueMicrotask(() => {
      queueMicrotask(() => {
        const s = useGrading.getState();
        if (s.conflicts[slug] || s.drafts[slug] || useGrading.storedDraft?.(slug)) return;
        void deleteGradingDraft(slug, rev).catch(() => {});
      });
    });
  };
  const schedule = (slug: string, wait = DEBOUNCE_MS) => {
    const t = timers.get(slug);
    if (t) clearTimeout(t);
    timers.set(slug, setTimeout(() => void push(slug), wait));
  };
  const visible = () => {
    if (document.visibilityState === "visible") resume();
  };
  const resume = () => {
    failures.clear();
    const { drafts, conflicts } = useGrading.getState();
    for (const [slug, draft] of Object.entries(drafts)) {
      if (!conflicts[slug] && sent.get(slug) !== draftKey(draft)) schedule(slug);
    }
  };

  /** Drops this browser's copies of other pages' drafts that were saved or discarded elsewhere. */
  const prune = async ({ key, trades }: StoredDraftsRef) => {
    const carried = carriedDrafts(key, trades);
    const ids = Object.keys(carried).filter((slug) => UUID.test(slug));
    if (!ids.length || !navigator.onLine) return;
    const status = await draftStatus(ids).catch(() => null);
    if (!live || !status) return;
    // Only what the server read (it reads at most 200 at once); the rest wait for the next load.
    const checked = new Set(ids.slice(0, 200));
    // Each is dropped only if storage still holds that exact draft and rev: one another tab edited meanwhile stays.
    const revs = Object.fromEntries(Object.entries(carried).map(([slug, c]) => [slug, c.rev]));
    dropStoredDrafts(key, Object.fromEntries(settledCarried(revs, status, checked).map((slug) => [slug, carried[slug]!])));
  };

  void (async () => {
    await useGrading.persist?.rehydrate();
    if (!live) return;
    // A failed read is not proof that a synced draft was finished on another device.
    if (server) useGrading.getState().syncFromServer(server);
    const start = useGrading.getState();
    for (const [slug, d] of Object.entries(server ?? {})) {
      const mine = start.drafts[slug];
      if (mine && draftKey(mine) === draftKey(d.body)) sent.set(slug, draftKey(mine));
    }
    // This browser's drafts the server lacks or holds older: send them.
    resume();
    window.addEventListener("online", resume);
    // Retries spent while the browser thought it was online: coming back to the tab tries again.
    document.addEventListener("visibilitychange", visible);
    if (stored) void prune(stored);

    unsubscribe = useGrading.subscribe((next, prev) => {
      for (const [slug, draft] of Object.entries(next.drafts)) {
        if (draft === prev.drafts[slug] && !(prev.conflicts[slug] && !next.conflicts[slug])) continue;
        if (next.conflicts[slug]) continue;
        // Took the other device's draft: it is what the server holds. Not another tab's: that one may
        // never have reached the server, so it is sent like any new draft (#205 review).
        if (prev.conflicts[slug] && !prev.conflicts[slug].local && next.draftRevs[slug] === prev.conflicts[slug].rev && draft !== prev.drafts[slug]) {
          sent.set(slug, draftKey(draft));
          continue;
        }
        // Kept this one: write it over the server's on its rev.
        if (prev.conflicts[slug]) sent.delete(slug);
        failures.delete(slug);
        schedule(slug);
      }
      for (const slug of Object.keys(prev.drafts)) {
        if (slug in next.drafts) continue;
        const t = timers.get(slug);
        if (t) clearTimeout(t);
        timers.delete(slug);
        sent.delete(slug);
        failures.delete(slug);
        // A save ends it in the database. Only an explicit discard should delete a server draft.
        const rev = prev.draftRevs[slug];
        if (next.saved[slug] === prev.saved[slug] && rev && !prev.conflicts[slug]) discardOnServer(slug, rev);
      }
      // "Keep this one" on a discard that met another tab's newer draft: now the discard stands.
      for (const [slug, c] of Object.entries(prev.conflicts)) {
        if (!c.local || next.conflicts[slug] || slug in next.drafts || next.saved[slug] !== prev.saved[slug]) continue;
        // On the newest rev known here: a push of this tab's may have landed while the choice was open.
        const rev = Math.max(next.draftRevs[slug] ?? 0, serverRev.get(slug) ?? 0);
        if (rev) discardOnServer(slug, rev);
      }
    });
  })();

  return () => {
    live = false;
    window.removeEventListener("online", resume);
    document.removeEventListener("visibilitychange", visible);
    unsubscribe?.();
    for (const t of timers.values()) clearTimeout(t);
  };
}
