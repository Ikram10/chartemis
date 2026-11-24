/**
 * How a saved version names itself (Q104, Ikram 24 Nov 2026), and whether a draft changes anything.
 *
 * Only the seeded version 1 is a doc's rubric as written, so only it names a rubric version. An edit
 * says what it was edited from: "Version 2 · edited from version 1 (rubric v3.5)", then
 * "Version 3 · edited from version 2". From migration 0013 a new draft's `source` is blank; a draft
 * started before 0013 copied version 1's source, so an edit's own source is never read here.
 */

import { taxonomyDiff, versionDiff } from "./diff";
import type { StrategyContent, TaxonomyContent } from "./content";

export interface VersionOrigin {
  readonly number: number;
  /** The doc the version was seeded from, e.g. "audit_rubric.md v3.5 §1"; blank for an edit. */
  readonly source: string;
  /** The version the draft was copied from; absent for the seeded version 1. */
  readonly basedOn?: { readonly number: number; readonly source: string };
}

/** The doc version in a source line: "audit_rubric.md v3.5 §1" → "v3.5". */
export const rubricVersionOf = (source: string): string | undefined => /\bv\d+(\.\d+)*\b/.exec(source)?.[0];

/** "Version 1 · rubric v3.5", "Version 2 · edited from version 1 (rubric v3.5)", "Version 3 · edited from version 2". */
export function versionLabel(v: VersionOrigin): string {
  if (v.basedOn && v.basedOn.number >= v.number) throw new RangeError(`version ${v.number} can't be based on version ${v.basedOn.number}`);
  if (!v.basedOn) {
    const rubric = v.number === 1 ? rubricVersionOf(v.source) : undefined;
    return `Version ${v.number}${rubric ? ` · rubric ${rubric}` : ""}`;
  }
  const rubric = v.basedOn.number === 1 ? rubricVersionOf(v.basedOn.source) : undefined;
  return `Version ${v.number} · edited from version ${v.basedOn.number}${rubric ? ` (rubric ${rubric})` : ""}`;
}

/** True when a draft is the same as the version it came from, so there is nothing to publish. */
export const isUnchanged = (older: StrategyContent, newer: StrategyContent): boolean => versionDiff(older, newer).length === 0;

/** True when a taxonomy draft is the same as the version it came from (order, names and source included). */
export const isTaxonomyUnchanged = (older: TaxonomyContent, newer: TaxonomyContent): boolean => taxonomyDiff(older, newer).length === 0;

/**
 * A taxonomy version's label: "Version 1", "Version 2 · edited from version 1". The taxonomy is
 * versioned on its own, so its label names no rubric version.
 */
export const taxonomyVersionLabel = (v: VersionOrigin): string =>
  versionLabel({ number: v.number, source: "", ...(v.basedOn ? { basedOn: { number: v.basedOn.number, source: "" } } : {}) });
