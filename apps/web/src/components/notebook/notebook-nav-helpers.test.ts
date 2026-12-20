import { describe, expect, it } from "vitest";
import {
  computeRestoredLimit,
  computeVisibleWindow,
  filterFolderEntries,
  INITIAL_VISIBLE_ROWS,
  LOAD_MORE_STEP,
  MAX_RESTORE_WINDOW,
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
    const win = computeVisibleWindow(entries, INITIAL_VISIBLE_ROWS, lateHref);

    expect(win.visible).toHaveLength(INITIAL_VISIBLE_ROWS);
    expect(win.remaining).toBe(20_000 - INITIAL_VISIBLE_ROWS);
    expect(win.activeIndex).toBe(19_499);
    expect(win.pinnedActive?.href).toBe(lateHref);
  });

  it("does not duplicate the active note in pinnedActive when it is already inside the visible window", () => {
    const entries = makeEntries(250);
    const earlyHref = "/notebook/trade/id-42";
    const win = computeVisibleWindow(entries, INITIAL_VISIBLE_ROWS, earlyHref);

    expect(win.visible).toHaveLength(100);
    expect(win.activeIndex).toBe(41);
    expect(win.pinnedActive).toBeNull();
    expect(win.remaining).toBe(150);
  });

  it("grows the window by LOAD_MORE_STEP and drops pinnedActive once the active row enters the window", () => {
    const entries = makeEntries(250);
    const midHref = "/notebook/trade/id-150";

    const first = computeVisibleWindow(entries, INITIAL_VISIBLE_ROWS, midHref);
    expect(first.pinnedActive?.href).toBe(midHref);
    expect(first.remaining).toBe(150);

    const second = computeVisibleWindow(entries, INITIAL_VISIBLE_ROWS + LOAD_MORE_STEP, midHref);
    expect(second.visible).toHaveLength(200);
    expect(second.pinnedActive).toBeNull();
    expect(second.remaining).toBe(50);

    const third = computeVisibleWindow(entries, INITIAL_VISIBLE_ROWS + LOAD_MORE_STEP * 2, midHref);
    expect(third.visible).toHaveLength(250);
    expect(third.remaining).toBe(0);
  });

  it("F3: restores sufficient bounded rows for deep anchors (350, 950), caps huge offsets, and handles deleted anchors", () => {
    const entries1k = makeEntries(1000);
    expect(
      computeRestoredLimit(entries1k, { entryKey: "trade-350", offsetTop: -12, scrollTop: 18000, loadedLimit: 400 }),
    ).toBe(400);
    expect(
      computeRestoredLimit(entries1k, { entryKey: "trade-950", offsetTop: -4, scrollTop: 52000, loadedLimit: 1000 }),
    ).toBe(1000);
    // Deleted anchor falls back safely to bounded loadedLimit
    expect(
      computeRestoredLimit(entries1k, { entryKey: "deleted-key", offsetTop: 0, scrollTop: 15000, loadedLimit: 400 }),
    ).toBe(400);

    // 20,000-row dataset never exceeds MAX_RESTORE_WINDOW
    const entries20k = makeEntries(20_000);
    expect(
      computeRestoredLimit(entries20k, { entryKey: "trade-19500", offsetTop: 0, scrollTop: 900000, loadedLimit: 20000 }),
    ).toBe(MAX_RESTORE_WINDOW);
  });
});
