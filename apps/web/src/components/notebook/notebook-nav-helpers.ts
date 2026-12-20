/**
 * Pure helpers for S3B Unified Notebook Navigation (scoped search and bounded anchor-aware progressive rendering).
 */

export const INITIAL_VISIBLE_ROWS = 100;
export const LOAD_MORE_STEP = 100;
/** Rows rendered before the saved anchor when restoring a deep browsing position (R3). */
export const RESTORE_LOOKBEHIND = 40;
/** Rows rendered from the saved anchor onward when restoring a deep browsing position (R3). */
export const RESTORE_LOOKAHEAD = 160;

export interface SearchableEntry {
  readonly key: string;
  readonly href: string;
  readonly title: string;
  readonly preview: string;
}

export interface WindowRange {
  readonly start: number;
  readonly end: number;
}

export const INITIAL_WINDOW: WindowRange = { start: 0, end: INITIAL_VISIBLE_ROWS };

export interface FolderBrowseAnchor {
  /** Key of the first visible entry in the unfiltered list viewport. */
  readonly entryKey: string;
  /** Offset (px) of that entry's top edge relative to the scroll container's top edge. */
  readonly offsetTop: number;
  /** Fallback scrollTop if the anchored entry was deleted or moved. */
  readonly scrollTop: number;
  /** Active window start index when the anchor was recorded. */
  readonly windowStart: number;
  /** Active window end index when the anchor was recorded. */
  readonly windowEnd: number;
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

/**
 * R3: Computes a bounded, anchor-aware window `[start, end)` capable of restoring a saved
 * browsing anchor at ANY depth (row 350, 950, 1,500, or 19,500 of 20,000) while keeping
 * mounted DOM rows strictly bounded (<= 200 rows on restore).
 */
export function computeRestoredWindow<T extends SearchableEntry>(
  entries: readonly T[],
  anchor: FolderBrowseAnchor | undefined,
): WindowRange {
  if (!anchor || entries.length === 0) {
    return { start: 0, end: Math.min(entries.length, INITIAL_VISIBLE_ROWS) };
  }
  const idx = entries.findIndex((e) => e.key === anchor.entryKey);
  if (idx >= 0) {
    if (idx < INITIAL_VISIBLE_ROWS) {
      return { start: 0, end: Math.min(entries.length, INITIAL_VISIBLE_ROWS) };
    }
    const start = Math.max(0, idx - RESTORE_LOOKBEHIND);
    const end = Math.min(entries.length, idx + RESTORE_LOOKAHEAD);
    return { start, end };
  }
  // Anchor was deleted or moved: fall back safely to a bounded window near its prior start.
  const maxStart = Math.max(0, entries.length - INITIAL_VISIBLE_ROWS);
  const start = Math.max(0, Math.min(anchor.windowStart, maxStart));
  const end = Math.min(entries.length, start + INITIAL_VISIBLE_ROWS);
  return { start, end };
}

export interface VisibleWindow<T extends SearchableEntry> {
  /** Progressively rendered slice `entries.slice(start, end)`. */
  readonly visible: readonly T[];
  /**
   * When the active note (`currentHref`) exists in `entries` outside `[start, end)`,
   * it is returned here so the UI keeps it immediately reachable without mounting thousands of rows.
   */
  readonly pinnedActive: T | null;
  /** 0-based index of `currentHref` in `entries`, or -1 if absent. */
  readonly activeIndex: number;
  /** Number of entries before `start` not currently mounted. */
  readonly remainingBefore: number;
  /** Number of entries after `end` not currently mounted. */
  readonly remainingAfter: number;
  readonly start: number;
  readonly end: number;
}

/**
 * Computes the bounded progressive-rendering window `[start, end)` for a folder's entries (N-3 / R3).
 */
export function computeVisibleWindow<T extends SearchableEntry>(
  entries: readonly T[],
  range: WindowRange,
  currentHref: string | null,
): VisibleWindow<T> {
  const start = Math.max(0, Math.min(range.start, entries.length));
  const end = Math.min(entries.length, Math.max(start, range.end));
  const visible = entries.slice(start, end);
  const activeIndex = currentHref ? entries.findIndex((e) => e.href === currentHref) : -1;
  const pinnedActive =
    activeIndex >= 0 && (activeIndex < start || activeIndex >= end)
      ? (entries[activeIndex] ?? null)
      : null;
  const remainingBefore = start;
  const remainingAfter = Math.max(0, entries.length - end);
  return { visible, pinnedActive, activeIndex, remainingBefore, remainingAfter, start, end };
}
