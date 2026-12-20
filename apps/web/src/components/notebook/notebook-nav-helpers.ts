/**
 * Pure helpers for S3B Unified Notebook Navigation (scoped search and bounded progressive rendering).
 */

export const INITIAL_VISIBLE_ROWS = 100;
export const LOAD_MORE_STEP = 100;

export interface SearchableEntry {
  readonly key: string;
  readonly href: string;
  readonly title: string;
  readonly preview: string;
}

/**
 * Filters a complete loaded folder's entries by case-insensitive substring match on title and preview.
 * Always runs across the full loaded array, never limited to the progressively rendered slice.
 */
export function filterFolderEntries<T extends SearchableEntry>(entries: readonly T[], query: string): readonly T[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter((e) => e.title.toLowerCase().includes(q) || e.preview.toLowerCase().includes(q));
}

export interface VisibleWindow<T extends SearchableEntry> {
  /** Progressively rendered slice of entries, bounded to `limit`. */
  readonly visible: readonly T[];
  /**
   * When the active note (`currentHref`) exists in `entries` at an index >= `limit`, it is returned
   * here so the UI can keep it immediately reachable without mounting thousands of preceding rows.
   */
  readonly pinnedActive: T | null;
  /** 0-based index of `currentHref` in `entries`, or -1 if absent. */
  readonly activeIndex: number;
  /** Number of entries in `entries` not yet mounted in `visible`. */
  readonly remaining: number;
}

/**
 * Computes the bounded progressive-rendering window for a folder's entries (N-3).
 */
export function computeVisibleWindow<T extends SearchableEntry>(
  entries: readonly T[],
  limit: number,
  currentHref: string | null,
): VisibleWindow<T> {
  const safeLimit = Math.max(1, limit);
  const visible = entries.length > safeLimit ? entries.slice(0, safeLimit) : entries;
  const activeIndex = currentHref ? entries.findIndex((e) => e.href === currentHref) : -1;
  const pinnedActive = activeIndex >= safeLimit ? (entries[activeIndex] ?? null) : null;
  const remaining = Math.max(0, entries.length - visible.length);
  return { visible, pinnedActive, activeIndex, remaining };
}
