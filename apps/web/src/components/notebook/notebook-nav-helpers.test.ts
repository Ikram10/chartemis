import { describe, expect, it } from "vitest";
import {
  computeRestoredWindow,
  computeVisibleWindow,
  filterFolderEntries,
  INITIAL_VISIBLE_ROWS,
  INITIAL_WINDOW,
  LOAD_MORE_STEP,
  type SearchableEntry,
} from "./notebook-nav-helpers";

function makeEntries(count: number): SearchableEntry[] {
  return Array.from({ length: count }, (_, i) => ({
    key: `trade-${i + 1}`,
    href: `/notebook/trade/id-${i + 1}`,
    title: `EUR/USD · Trade #${i + 1}`,
    preview: i === count - 1 ? "Late needle entry London sweep" : `Routine note preview ${i + 1}`,
  }));
}

describe("notebook-nav-helpers", () => {
  it("filters across the complete loaded folder including entries beyond the initial 100-row window", () => {
    const entries = makeEntries(1000);
    const byPreview = filterFolderEntries(entries, "late needle");
    expect(byPreview).toHaveLength(1);
    expect(byPreview[0]!.key).toBe("trade-1000");

    const byTitle = filterFolderEntries(entries, "trade #999");
    expect(byTitle).toHaveLength(1);
    expect(byTitle[0]!.key).toBe("trade-999");

    expect(filterFolderEntries(entries, "   ")).toBe(entries);
    expect(filterFolderEntries(entries, "nonexistent-term")).toHaveLength(0);
  });

  it("caps mounted rows at the progressive limit and keeps a late active note reachable via pinnedActive", () => {
    const entries = makeEntries(20_000);
    const lateHref = "/notebook/trade/id-19500";
    const win = computeVisibleWindow(entries, INITIAL_WINDOW, lateHref);

    expect(win.visible).toHaveLength(INITIAL_VISIBLE_ROWS);
    expect(win.remainingBefore).toBe(0);
    expect(win.remainingAfter).toBe(20_000 - INITIAL_VISIBLE_ROWS);
    expect(win.activeIndex).toBe(19_499);
    expect(win.pinnedActive?.href).toBe(lateHref);
  });

  it("does not duplicate the active note in pinnedActive when it is already inside the visible window", () => {
    const entries = makeEntries(250);
    const earlyHref = "/notebook/trade/id-42";
    const win = computeVisibleWindow(entries, INITIAL_WINDOW, earlyHref);

    expect(win.visible).toHaveLength(100);
    expect(win.activeIndex).toBe(41);
    expect(win.pinnedActive).toBeNull();
    expect(win.remainingAfter).toBe(150);
  });

  it("grows the window by LOAD_MORE_STEP and drops pinnedActive once the active row enters the window", () => {
    const entries = makeEntries(250);
    const midHref = "/notebook/trade/id-150";

    const first = computeVisibleWindow(entries, INITIAL_WINDOW, midHref);
    expect(first.pinnedActive?.href).toBe(midHref);
    expect(first.remainingAfter).toBe(150);

    const second = computeVisibleWindow(entries, { start: 0, end: INITIAL_VISIBLE_ROWS + LOAD_MORE_STEP }, midHref);
    expect(second.visible).toHaveLength(200);
    expect(second.pinnedActive).toBeNull();
    expect(second.remainingAfter).toBe(50);

    const third = computeVisibleWindow(entries, { start: 0, end: INITIAL_VISIBLE_ROWS + LOAD_MORE_STEP * 2 }, midHref);
    expect(third.visible).toHaveLength(250);
    expect(third.remainingAfter).toBe(0);
  });

  it("R3: restores bounded anchor-aware windows at rows 350, 950, 1,500, and 19,500 (<= 200 rows) and handles deleted anchors", () => {
    const entries20k = makeEntries(20_000);

    for (const row of [350, 950, 1500, 19500]) {
      const range = computeRestoredWindow(entries20k, {
        entryKey: `trade-${row}`,
        offsetTop: -8,
        scrollTop: row * 56,
        windowStart: 0,
        windowEnd: row + 50,
      });
      const win = computeVisibleWindow(entries20k, range, "/notebook/trade/id-1");
      expect(win.visible.length).toBeLessThanOrEqual(200);
      expect(win.visible.some((e) => e.key === `trade-${row}`)).toBe(true);
      expect(win.remainingBefore).toBeGreaterThan(0);
      // Active document (#1) remains reachable via pinnedActive even when browsing row 19,500
      expect(win.pinnedActive?.href).toBe("/notebook/trade/id-1");
    }

    // Deleted/moved anchor falls back gracefully without crashing
    const fallback = computeRestoredWindow(entries20k, {
      entryKey: "deleted-key",
      offsetTop: 0,
      scrollTop: 90000,
      windowStart: 1460,
      windowEnd: 1660,
    });
    expect(fallback.end - fallback.start).toBe(INITIAL_VISIBLE_ROWS);
    expect(fallback.start).toBe(1460);
  });
});
