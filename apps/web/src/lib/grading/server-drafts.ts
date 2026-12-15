import type { Emotion } from "@chartemis/core";
import type { GradeDraft } from "./engine";

/**
 * Grading drafts on the server (Q137 reopened by the Codex trader review, Ikram 12 Dec 2026): a grade
 * started on one device finishes on another. The browser still keeps its own copy (fast, works offline);
 * each draft also carries the server rev it was last synced at, so a draft changed on two devices is
 * never overwritten silently: the panel asks which one to keep.
 */

export interface ServerDraft {
  readonly body: GradeDraft;
  readonly rev: number;
}

/** A draft from another device that differs from this one; `theirs` null = finished or discarded there. */
export interface DraftConflict {
  readonly theirs: GradeDraft | null;
  readonly rev: number;
  /** Raised by another tab in this browser (its edit never reached the server), not another device. */
  readonly local?: boolean;
}

const RESULTS = new Set(["met", "missed", "na"]);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The stored JSON as a draft, or null when it isn't one (an older or damaged body is left out, never guessed). */
export function parseDraft(raw: unknown): GradeDraft | null {
  if (!isRecord(raw)) return null;
  const { modelId, discretionary, results, reasons, tagIds, emotion, executionStars, stopText } = raw;
  if (!(modelId === null || typeof modelId === "string") || typeof discretionary !== "boolean" || typeof stopText !== "string") return null;
  if (!isRecord(results) || !Object.values(results).every((r) => typeof r === "string" && RESULTS.has(r))) return null;
  if (!isRecord(reasons) || !Object.values(reasons).every((r) => typeof r === "string")) return null;
  if (!Array.isArray(tagIds) || !tagIds.every((t) => typeof t === "string")) return null;
  if (!(emotion === null || emotion === undefined || typeof emotion === "string")) return null;
  const stars = executionStars === undefined || executionStars === null ? null : executionStars;
  if (stars !== null && !(typeof stars === "number" && Number.isInteger(stars) && stars >= 1 && stars <= 5)) return null;
  return {
    modelId,
    discretionary,
    results: results as GradeDraft["results"],
    reasons: reasons as GradeDraft["reasons"],
    tagIds: tagIds as string[],
    emotion: (emotion ?? null) as Emotion | null,
    executionStars: stars,
    stopText,
  };
}

/** One canonical JSON per draft, so two equal drafts compare equal whatever their key order. */
export function draftKey(d: GradeDraft): string {
  const sorted = (o: Readonly<Record<string, string>>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  return JSON.stringify([d.modelId, d.discretionary, sorted(d.results), sorted(d.reasons), [...d.tagIds].sort(), d.emotion ?? null, d.executionStars ?? null, d.stopText]);
}

export const sameDraft = (a: GradeDraft, b: GradeDraft) => draftKey(a) === draftKey(b);

export interface Reconciled {
  readonly drafts: Record<string, GradeDraft>;
  /** The server rev each draft is based on (0 = not on the server yet). */
  readonly revs: Record<string, number>;
  readonly conflicts: Record<string, DraftConflict>;
}

/**
 * This browser's drafts against the server's, when the page opens.
 * - Only on the server: taken (started on another device).
 * - On both, equal: in step.
 * - On both, different: this browser's is kept when it was based on the server's rev (edits not sent
 *   yet); otherwise the other device saved since, and the panel asks.
 * - Only here: sent when it never reached the server; dropped when it had (the grade was saved or the
 *   draft discarded on another device).
 * `slugs`: the trades this page can grade; others are left alone.
 */
export function reconcile(
  local: Readonly<Record<string, GradeDraft>>,
  base: Readonly<Record<string, number>>,
  server: Readonly<Record<string, ServerDraft>>,
  slugs: ReadonlySet<string>,
): Reconciled {
  const drafts: Record<string, GradeDraft> = {};
  const revs: Record<string, number> = {};
  const conflicts: Record<string, DraftConflict> = {};
  for (const slug of new Set([...Object.keys(local), ...Object.keys(server)])) {
    if (!slugs.has(slug)) continue;
    const mine = local[slug];
    const theirs = server[slug];
    const was = base[slug];
    if (theirs && !mine) {
      drafts[slug] = theirs.body;
      revs[slug] = theirs.rev;
    } else if (theirs && mine) {
      drafts[slug] = mine;
      if (!sameDraft(mine, theirs.body) && was !== theirs.rev) {
        // Only the draft and its base persist. Adopting their rev here would authorise a push on reload.
        revs[slug] = was ?? 0;
        conflicts[slug] = { theirs: theirs.body, rev: theirs.rev };
      } else {
        revs[slug] = theirs.rev;
      }
    } else if (mine) {
      if (was !== undefined && was > 0) continue;
      drafts[slug] = mine;
      revs[slug] = 0;
    }
  }
  return { drafts, revs, conflicts };
}

/**
 * Which of this browser's carried drafts (trades outside the page, with their last synced rev) were
 * settled elsewhere, by the same rule `reconcile` applies on the page (#200 review):
 * - the trade is gone or not yours: it can't be graded, so its draft goes;
 * - a live trade whose draft had reached the server (rev > 0), where the server no longer holds one:
 *   it was saved (0038's trigger) or discarded on another device, so this copy goes.
 * Kept: a removed trade's draft (it can be restored), a backtest trade's (server sync never covers it),
 * a draft that never reached the server, one the server still holds, and anything the server didn't read.
 */
export function settledCarried(
  carried: Readonly<Record<string, number>>,
  status: { readonly open: readonly string[]; readonly kept: readonly string[]; readonly drafted: readonly string[] },
  checked: ReadonlySet<string>,
): string[] {
  const open = new Set(status.open);
  const kept = new Set(status.kept);
  const drafted = new Set(status.drafted);
  return Object.entries(carried)
    .filter(([slug, rev]) => checked.has(slug) && !kept.has(slug) && (!open.has(slug) || (rev > 0 && !drafted.has(slug))))
    .map(([slug]) => slug);
}
