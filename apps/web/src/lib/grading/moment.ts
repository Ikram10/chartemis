/**
 * The grading moment (design refresh Phase 4, Ikram 8 Dec 2026): after a save, the next trade
 * slides in, the saved trade's queue row ticks, and an emptied queue gets its brass sweep. Each of
 * those screens asks whether it was reached by a save just now, so a first visit or a reload never
 * moves. A time window, not a one-shot flag: the queue home swaps to the next trade on commit and
 * the route then opens it again, and both must see the same answer. Kept in this tab only: it is
 * a cue for motion, never data.
 */

/** How long after a save the next screen still counts as reached by it. */
export const SAVE_MOMENT_MS = 1500;

/** How long the verdict stamp holds before the panel moves on (the `verdict-stamp` animation). */
export const STAMP_MS = 160;

let last: { readonly slug: string; readonly at: number } | null = null;

/** Called once a grade is saved. */
export function markSaved(slug: string, at: number = Date.now()): void {
  last = { slug, at };
}

/** True when a grade was saved in the last moment: for `slug` only, or any trade when left out. */
export function savedJustNow(slug?: string, at?: number): boolean {
  // No clock read until a save exists: a server prerender never has one (and may not read the time).
  if (!last) return false;
  const now = at ?? Date.now();
  if (now - last.at > SAVE_MOMENT_MS || now < last.at) return false;
  return slug === undefined || last.slug === slug;
}

/** Tests only. */
export function resetSaveMoment(): void {
  last = null;
}
