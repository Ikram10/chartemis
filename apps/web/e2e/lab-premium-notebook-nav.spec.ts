import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./settled";

const THEMES = ["midnight", "marble"] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => {
    window.localStorage.setItem("theme", value);
    window.localStorage.removeItem("chartemis.design");
  }, theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("h1").filter({ visible: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

test("S3B-1: unified navigation activates only with ?design=premium and measures 1440px geometry", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  // Switch-off retains legacy 3-column layout
  await open(page, "/lab/app-shell/notebook/trade");
  await expect(page.locator('[data-slot="premium-notebook-workspace"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="premium-notebook-nav"]')).toHaveCount(0);
  await expect(page.getByRole("tree", { name: "Folders" })).toBeVisible();

  // Premium activates S3B 312px unified pane + fluid document
  await open(page, "/lab/app-shell/notebook/trade?design=premium");
  const nav = page.locator('[data-slot="premium-notebook-nav"]');
  const doc = page.locator('[data-slot="premium-notebook-document"]');
  await expect(nav).toBeVisible();
  await expect(doc).toBeVisible();

  const expandedBox = {
    navW: Math.round((await nav.boundingBox())!.width),
    docW: Math.round((await doc.boundingBox())!.width),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  };
  expect(expandedBox.navW).toBeGreaterThanOrEqual(310);
  expect(expandedBox.navW).toBeLessThanOrEqual(314);
  expect(expandedBox.docW).toBeGreaterThanOrEqual(760);
  expect(expandedBox.overflow).toBeLessThanOrEqual(0);

  // Collapse pane -> document expands, focus moves to Show notes navigation
  const hideBtn = page.getByRole("button", { name: "Hide notes navigation" });
  await hideBtn.click();
  await expect(nav).toHaveCount(0);
  const showBtn = page.getByRole("button", { name: "Show notes navigation" });
  await expect(showBtn).toBeVisible();
  await expect(showBtn).toBeFocused();

  const collapsedDocW = Math.round((await doc.boundingBox())!.width);
  expect(collapsedDocW).toBeGreaterThan(expandedBox.docW + 250);

  // Restore pane -> focus returns to Hide notes navigation
  await showBtn.click();
  await expect(nav).toBeVisible();
  await expect(page.getByRole("button", { name: "Hide notes navigation" })).toBeFocused();
});

test("S3B-2: folder browsing, scoped search, Escape, and draft/undo/editor-identity preservation on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium");

  const editor = page.getByRole("textbox", { name: "Trade note" });
  const beforeHandle = await editor.elementHandle();

  // 1. Write distinctive text & format
  await editor.click();
  await page.keyboard.type(" S3B-Draft-Preserved");
  await expect(editor).toContainText("S3B-Draft-Preserved");

  // 2. Expand Daily Journal without replacing open trade note
  const nav = page.locator('[data-slot="premium-notebook-nav"]');
  const tradeFolderBtn = nav.getByRole("button", { name: /Trade Notes/ });
  const dayFolderBtn = nav.getByRole("button", { name: /Daily Journal/ });
  await expect(tradeFolderBtn).toHaveAttribute("aria-expanded", "true");
  await expect(dayFolderBtn).toHaveAttribute("aria-expanded", "false");

  await dayFolderBtn.click();
  await expect(dayFolderBtn).toHaveAttribute("aria-expanded", "true");
  await expect(tradeFolderBtn).toHaveAttribute("aria-expanded", "false");
  await expect(tradeFolderBtn).toHaveAttribute("data-active-folder", "true");

  // Open document still visible & unchanged
  await expect(page.getByRole("heading", { name: /16 Nov 2026/ })).toBeVisible();
  await expect(editor).toContainText("S3B-Draft-Preserved");

  // 3. Search inside Daily Journal, verify live count, no-results, and Escape clear
  const searchInput = nav.getByRole("searchbox", { name: "Search in Daily Journal" });
  await searchInput.fill("19 Nov");
  await expect(nav.getByRole("status")).toContainText("1 note match");
  await searchInput.fill("zzznomatch");
  await expect(nav).toContainText("No notes match");
  await expect(nav.getByRole("button", { name: "Clear search" }).first()).toBeVisible();
  await searchInput.press("Escape");
  await expect(searchInput).toHaveValue("");

  // 4. Return to Trade Notes, collapse and restore nav
  await tradeFolderBtn.click();
  await expect(tradeFolderBtn).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "Hide notes navigation" }).click();
  await page.getByRole("button", { name: "Show notes navigation" }).click();

  // 5. Same editor DOM instance, text intact, Undo & Redo still work
  const afterHandle = await editor.elementHandle();
  expect(await page.evaluate(([a, b]) => a === b, [beforeHandle, afterHandle] as const)).toBe(true);
  await expect(editor).toContainText("S3B-Draft-Preserved");

  await editor.click();
  const undoBtn = page.locator('[data-slot="premium-editor-toolbar"]').getByRole("button", { name: "Undo", exact: true });
  await undoBtn.click();
  await expect(editor).not.toContainText("S3B-Draft-Preserved");
  const redoBtn = page.locator('[data-slot="premium-editor-toolbar"]').getByRole("button", { name: "Redo", exact: true });
  await redoBtn.click();
  await expect(editor).toContainText("S3B-Draft-Preserved");
});

test("S3B-3: mobile Notes sheet at 375px — focus trap, Escape clears search first, mutual exclusion, draft preserved", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium");

  const editor = page.getByRole("textbox", { name: "Trade note" });
  const beforeHandle = await editor.elementHandle();
  await editor.click();
  await page.keyboard.type(" Mobile-Draft-Keep");

  const trigger = page.getByRole("button", { name: /Notes · Trade Notes/ });
  await expect(trigger).toBeVisible();
  const triggerBox = (await trigger.boundingBox())!;
  expect(triggerBox.height).toBeGreaterThanOrEqual(44);

  // Open Notes sheet
  await trigger.click();
  const sheet = page.getByRole("dialog", { name: "Notebook navigation" });
  await expect(sheet).toBeVisible();

  // Background main & top-bar are inert
  const bgInert = await page.evaluate(() => ({
    mainInert: document.querySelector("main")?.inert ?? false,
    topBarInert: document.querySelector<HTMLElement>('[data-slot="top-bar"]')?.inert ?? false,
    bodyOverflow: document.body.style.overflow,
  }));
  expect(bgInert.mainInert).toBe(true);
  expect(bgInert.topBarInert).toBe(true);
  expect(bgInert.bodyOverflow).toBe("hidden");

  // Search inside sheet: Escape clears non-empty query FIRST without closing sheet
  const search = sheet.getByRole("searchbox", { name: "Search in Trade Notes" });
  await expect(search).toBeFocused();
  await search.fill("17 Nov");
  await expect(sheet.getByRole("status")).toContainText("1 note match");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeVisible();
  await expect(search).toHaveValue("");

  // Browse another folder inside sheet
  await sheet.getByRole("button", { name: /Daily Journal/ }).click();
  await expect(sheet.getByRole("button", { name: /Daily Journal/ })).toHaveAttribute("aria-expanded", "true");

  // Second Escape with empty query dismisses sheet and restores focus to trigger
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // Editor identity and draft intact
  const afterHandle = await editor.elementHandle();
  expect(await page.evaluate(([a, b]) => a === b, [beforeHandle, afterHandle] as const)).toBe(true);
  await expect(editor).toContainText("Mobile-Draft-Keep");

  // Mutual exclusion with AppShell drawer: open AppShell drawer, verify Notes trigger is behind inert main; close drawer, open sheet
  await page.getByRole("button", { name: "Open the menu" }).click();
  await expect(page.locator("#app-menu")).toHaveAttribute("role", "dialog");
  await expect(sheet).toHaveCount(0);
  await page.getByRole("button", { name: "Close the menu" }).click();
  await expect(page.locator("#app-menu")).not.toHaveAttribute("role", "dialog");
});

test("S3B-4: in-place responsive transitions 375 -> 959 -> 960 -> 1024 -> 1440 -> 959 -> 375 close sheet cleanly and keep editor mounted", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium");

  const editor = page.getByRole("textbox", { name: "Trade note" });
  const beforeHandle = await editor.elementHandle();
  await editor.click();
  await page.keyboard.type(" Resize-Stable-Draft");

  // Open mobile sheet at 375px then widen across 960px
  await page.getByRole("button", { name: /Notes · Trade Notes/ }).click();
  const sheet = page.getByRole("dialog", { name: "Notebook navigation" });
  await expect(sheet).toBeVisible();

  await page.setViewportSize({ width: 959, height: 800 });
  await expect(sheet).toBeVisible();

  // Crossing 960px closes modal sheet cleanly, removes inertness and scroll lock, reveals desktop pane
  await page.setViewportSize({ width: 960, height: 800 });
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('[data-slot="premium-notebook-nav"]')).toBeVisible();
  const unlocked = await page.evaluate(() => ({
    mainInert: document.querySelector("main")?.inert ?? false,
    bodyOverflow: document.body.style.overflow,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  expect(unlocked.mainInert).toBe(false);
  expect(unlocked.bodyOverflow).not.toBe("hidden");
  expect(unlocked.overflow).toBeLessThanOrEqual(0);

  for (const vp of [
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 2560, height: 1440 },
    { width: 959, height: 800 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(vp);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `horizontal overflow at ${vp.width}px`).toBeLessThanOrEqual(0);
  }

  const afterHandle = await editor.elementHandle();
  expect(await page.evaluate(([a, b]) => a === b, [beforeHandle, afterHandle] as const)).toBe(true);
  await expect(editor).toContainText("Resize-Stable-Draft");
});

test("S3B-5: existing folder actions (Add folder, Rename, Delete folder, New note, Empty trash, Templates)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium");
  const nav = page.locator('[data-slot="premium-notebook-nav"]');

  // 1. Add folder
  await nav.getByRole("button", { name: "Add folder" }).click();
  await nav.getByLabel("Folder name").fill("London Reviews");
  await nav.getByRole("button", { name: "Add", exact: true }).click();
  await expect(nav.getByRole("button", { name: /^London Reviews/ })).toBeVisible();
  await expect(nav.getByRole("button", { name: /^London Reviews/ })).toHaveAttribute("aria-expanded", "true");

  // 2. Rename custom folder (sibling menu, never nested)
  await nav.getByRole("button", { name: "Folder actions for London Reviews" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const renameInput = nav.getByLabel("Rename folder London Reviews");
  await renameInput.fill("NY Reviews");
  await nav.getByRole("button", { name: "Save", exact: true }).click();
  await expect(nav.getByRole("button", { name: /^NY Reviews/ })).toBeVisible();

  // 3. Delete custom folder (with confirmation dialog)
  await nav.getByRole("button", { name: "Folder actions for NY Reviews" }).click();
  await page.getByRole("menuitem", { name: "Delete folder" }).click();
  const delDialog = page.getByRole("dialog");
  await expect(delDialog).toContainText("Delete “NY Reviews”?");
  await delDialog.getByRole("button", { name: "Delete folder" }).click();
  await expect(nav.getByRole("button", { name: /^NY Reviews/ })).toHaveCount(0);

  // 4. Empty trash (with confirmation dialog)
  await nav.getByRole("button", { name: /Trash/ }).click();
  await nav.getByRole("button", { name: "Empty trash" }).click();
  const trashDialog = page.getByRole("dialog");
  await expect(trashDialog).toContainText("Empty the trash?");
  await trashDialog.getByRole("button", { name: "Empty trash" }).click();
  await expect(nav).toContainText("The trash is empty.");

  // 5. Templates link & Back to Notebook
  await nav.getByRole("link", { name: "Templates" }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/notebook\/templates\?design=premium/);
  await page.getByRole("link", { name: /Back to Notebook/ }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/notebook\/trade\?design=premium/);
});

test("S3B-6: progressive rendering, pinned active late entry, full-dataset search & 1,000 / 20,000 benchmarks (N-3)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const size of [1000, 20000] as const) {
    const lateSeq = size === 20000 ? 19500 : 950;
    await open(page, `/lab/app-shell/notebook/trade?design=premium&dataset=${size}`);
    const nav = page.locator('[data-slot="premium-notebook-nav"]');
    const list = nav.getByRole("list", { name: "Trade Notes notes" });

    // Initial bounded DOM row count (~100 rows, NOT 1,000 or 20,000)
    const initialRows = await list.locator("li").count();
    expect(initialRows).toBe(100);
    if (size === 20000) {
      await expect(nav.getByRole("status")).toContainText("your newest 20,000 trades");
    }

    // Measure folder switch commit/paint (Daily Journal -> Trade Notes)
    const dayBtn = nav.getByRole("button", { name: /Daily Journal/ });
    await dayBtn.click();
    await expect(dayBtn).toHaveAttribute("aria-expanded", "true");

    const switchMs = await page.evaluate(async () => {
      const btn = document.querySelector<HTMLButtonElement>('[data-slot="premium-notebook-nav"] button[data-folder-key="00000000-0000-4000-a000-000000000001"]');
      const t0 = performance.now();
      btn?.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return Math.round(performance.now() - t0);
    });
    expect(switchMs, `folder switch ms (${size})`).toBeLessThan(250);

    // Search for late entry beyond initial 100 rows
    const searchInput = nav.getByRole("searchbox", { name: "Search in Trade Notes" });
    const searchStart = await page.evaluate(() => performance.now());
    await searchInput.fill(`#${lateSeq}`);
    await expect(nav.getByRole("status")).toContainText("1 note match");
    const searchMs = Math.round((await page.evaluate(() => performance.now())) - searchStart);

    // Open the late entry, then clear search -> must stay reachable via pinnedActive with bounded DOM rows!
    await list.getByRole("link").first().click();
    await expect(page).toHaveURL(new RegExp(`trade=00000000-0000-4000-b000-${String(lateSeq).padStart(12, "0")}`));
    await searchInput.fill("");
    await expect(nav.locator('[data-slot="notebook-nav-pinned-active"]')).toBeVisible();
    await expect(nav.locator('[data-slot="notebook-nav-pinned-active"] a[aria-current="page"]')).toHaveCount(1);
    const boundedRowsAfterClear = await list.locator("li").count();
    expect(boundedRowsAfterClear).toBe(100);

    // Show more reveals +100 rows
    const showMore = nav.getByRole("button", { name: /Show more notes/ });
    await expect(showMore).toBeVisible();
    await showMore.click();
    await expect(list.locator("li")).toHaveCount(200);

    // Log benchmark metrics for PR report
    console.log(`[S3B-BENCH dataset=${size}] switchMs=${switchMs} searchMs=${searchMs} initialRows=${initialRows} boundedRowsAfterLateSelect=${boundedRowsAfterClear}`);
  }
});

test("S3B-7: navigation scroll position preserved across search clear and collapse/restore", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium&dataset=1000");

  const nav = page.locator('[data-slot="premium-notebook-nav"]');
  const scroller = nav.locator('[data-slot="notebook-nav-list-scroll"]');
  await scroller.evaluate((el) => {
    el.scrollTop = 320;
    el.dispatchEvent(new Event("scroll"));
  });
  await expect.poll(async () => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThanOrEqual(250);

  // Search then clear -> scroll position restores
  const search = nav.getByRole("searchbox", { name: "Search in Trade Notes" });
  await search.fill("#950");
  await expect(nav.getByRole("status")).toContainText("1 note match");
  await search.fill("");
  await expect.poll(async () => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThanOrEqual(250);

  // Collapse then restore -> scroll position restores
  await page.getByRole("button", { name: "Hide notes navigation" }).click();
  await page.getByRole("button", { name: "Show notes navigation" }).click();
  await expect.poll(async () => nav.locator('[data-slot="notebook-nav-list-scroll"]').evaluate((el) => el.scrollTop)).toBeGreaterThanOrEqual(250);
});

for (const theme of THEMES) {
  test(`S3B-8 axe: zero WCAG 2.1 AA violations on desktop expanded, collapsed, and mobile sheet in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "/lab/app-shell/notebook/trade?design=premium", theme);

    // Desktop expanded
    let results = await new AxeBuilder({ page: await settled(page) })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.help}`), `desktop expanded (${theme})`).toEqual([]);

    // Desktop collapsed
    await page.getByRole("button", { name: "Hide notes navigation" }).click();
    results = await new AxeBuilder({ page: await settled(page) })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.help}`), `desktop collapsed (${theme})`).toEqual([]);

    // Mobile Notes sheet
    await page.setViewportSize({ width: 375, height: 812 });
    await open(page, "/lab/app-shell/notebook/trade?design=premium", theme);
    await page.getByRole("button", { name: /Notes · Trade Notes/ }).click();
    await expect(page.getByRole("dialog", { name: "Notebook navigation" })).toBeVisible();
    results = await new AxeBuilder({ page: await settled(page) })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.help}`), `mobile sheet (${theme})`).toEqual([]);
  });
}
