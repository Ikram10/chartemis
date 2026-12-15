"use client";

import { useEffect, useRef } from "react";
import { deleteGradingDraft, saveGradingDraft } from "@/lib/grading/draft-actions";
import { draftKey, type ServerDraft } from "@/lib/grading/server-drafts";
import type { GradingStore } from "@/lib/grading/engine";

const DEBOUNCE_MS = 1200;

/**
 * Keeps this browser's grading drafts on the server (0038; Q137 reopened by the Codex trader review):
 * on load the browser's copy is reconciled with the server's, then each draft is pushed a moment after
 * its last change, on the rev it was last synced at. A stale rev comes back as a conflict, which the
 * panel asks about (`DraftConflictNote`); nothing is pushed for that trade until it is answered.
 * A draft dropped here (Discard) is dropped on the server; a saved grade ends it there through 0038's trigger.
 */
export function useDraftSync(useGrading: GradingStore, serverDrafts: Readonly<Record<string, ServerDraft>> | null) {
  // Reconciled once per mount: a refreshed page brings a new object, possibly older than a push in flight.
  const first = useRef(serverDrafts);
  useEffect(() => {
    const server = first.current;
    let live = true;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    /** The draft each trade last matched on the server, so an unchanged draft is never sent again. */
    const sent = new Map<string, string>();
    const pushing = new Set<string>();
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
      pushing.add(slug);
      // The network can disappear while a server action is in flight. Keep the browser copy.
      const result = await saveGradingDraft(slug, s.draftRevs[slug] ?? 0, draft).catch(() => null);
      pushing.delete(slug);
      if (!live || !result) return;
      const now = useGrading.getState();
      // Graded or discarded while the push was in flight: the trigger or the delete ran first, so end the
      // draft this push just wrote, on its own rev.
      if (now.saved[slug] !== savedBefore || !now.drafts[slug]) {
        if (result.ok) void deleteGradingDraft(slug, result.rev).catch(() => {});
        return;
      }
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
      // Any other failure: the draft stays in this browser and is sent with its next change.
    };
    const schedule = (slug: string) => {
      const t = timers.get(slug);
      if (t) clearTimeout(t);
      timers.set(slug, setTimeout(() => void push(slug), DEBOUNCE_MS));
    };
    const resume = () => {
      const { drafts, conflicts } = useGrading.getState();
      for (const [slug, draft] of Object.entries(drafts)) {
        if (!conflicts[slug] && sent.get(slug) !== draftKey(draft)) schedule(slug);
      }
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

      unsubscribe = useGrading.subscribe((next, prev) => {
        for (const [slug, draft] of Object.entries(next.drafts)) {
          if (draft === prev.drafts[slug] && !(prev.conflicts[slug] && !next.conflicts[slug])) continue;
          if (next.conflicts[slug]) continue;
          // Took the other device's draft: it is what the server holds.
          if (prev.conflicts[slug] && next.draftRevs[slug] === prev.conflicts[slug].rev && draft !== prev.drafts[slug]) {
            sent.set(slug, draftKey(draft));
            continue;
          }
          // Kept this one: write it over the server's on its rev.
          if (prev.conflicts[slug]) sent.delete(slug);
          schedule(slug);
        }
        for (const slug of Object.keys(prev.drafts)) {
          if (slug in next.drafts) continue;
          const t = timers.get(slug);
          if (t) clearTimeout(t);
          timers.delete(slug);
          sent.delete(slug);
          // A save ends it in the database. Only an explicit discard should delete a server draft.
          const rev = prev.draftRevs[slug];
          if (next.saved[slug] === prev.saved[slug] && rev && !prev.conflicts[slug]) {
            void deleteGradingDraft(slug, rev).catch(() => {});
          }
        }
      });
    })();

    return () => {
      live = false;
      window.removeEventListener("online", resume);
      unsubscribe?.();
      for (const t of timers.values()) clearTimeout(t);
    };
  }, [useGrading]);
}
