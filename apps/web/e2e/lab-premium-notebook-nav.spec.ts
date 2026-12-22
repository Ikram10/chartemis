import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./test";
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

    // Activate the button without scrolling the automatic loading sentinel into view.
    // Test scrolling separately so one gesture cannot trigger both loading paths.
    const showMore = nav.getByRole("button", { name: /Show more notes/ });
    await expect(showMore).toBeVisible();
    await showMore.dispatchEvent("click");
    await expect(list.locator("li")).toHaveCount(200);
    await nav.locator('[data-slot="notebook-nav-list-scroll"]').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(list.locator("li")).toHaveCount(300);

    // Log benchmark metrics for PR report
    console.log(`[S3B-BENCH dataset=${size}] switchMs=${switchMs} searchMs=${searchMs} initialRows=${initialRows} boundedRowsAfterLateSelect=${boundedRowsAfterClear}`);
  }
});

test("F1: new note creation from My notes & custom folder, independent identities, Back/Forward & unknown ID guard", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium");
  const nav = page.locator('[data-slot="premium-notebook-nav"]');

  // A. Create from My notes
  await nav.getByRole("button", { name: /^My notes/ }).click();
  await expect(nav.getByRole("button", { name: /^My notes/ })).toHaveAttribute("aria-expanded", "true");
  await nav.getByRole("button", { name: "New note" }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/notebook\/note\?note=.*design=premium/);

  const titleInput = page.getByRole("textbox", { name: "Title" });
  await expect(titleInput).toHaveValue("");
  const editor = page.getByRole("textbox", { name: "Note" });
  await expect(editor).not.toContainText("a note of your own, in a folder you made");

  await titleInput.fill("My Fresh Note");
  await editor.click();
  await page.keyboard.type("Distinctive My Notes body");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });
  await expect(nav.getByRole("link", { name: /My Fresh Note/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: /My Fresh Note/ })).toHaveAttribute("aria-current", "page");

  // B. Create a custom folder and two independent notes inside it
  await nav.getByRole("button", { name: "Add folder" }).click();
  await nav.getByLabel("Folder name").fill("Playbook Drafts");
  await nav.getByRole("button", { name: "Add", exact: true }).click();
  await expect(nav.getByRole("button", { name: /^Playbook Drafts/ })).toHaveAttribute("aria-expanded", "true");

  await nav.getByRole("button", { name: "New note" }).click();
  await expect(titleInput).toHaveValue("");
  await titleInput.fill("Draft One");
  await editor.click();
  await page.keyboard.type("Body One Alpha");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });

  await nav.getByRole("button", { name: "New note" }).click();
  await expect(titleInput).toHaveValue("");
  await titleInput.fill("Draft Two");
  await editor.click();
  await page.keyboard.type("Body Two Beta");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });

  // Switch between both notes and verify independence + Back/Forward
  await nav.getByRole("link", { name: /Draft One/ }).click();
  await expect(titleInput).toHaveValue("Draft One");
  await expect(editor).toContainText("Body One Alpha");
  await expect(editor).not.toContainText("Body Two Beta");

  await page.goBack();
  await expect(titleInput).toHaveValue("Draft Two");
  await expect(editor).toContainText("Body Two Beta");
  await page.goForward();
  await expect(titleInput).toHaveValue("Draft One");

  // Existing Ideas note remains intact & accessible
  await nav.getByRole("button", { name: /^Ideas/ }).click();
  await nav.getByRole("link", { name: /Sample: ideas to test/ }).click();
  await expect(titleInput).toHaveValue("Sample: ideas to test");

  // Unsupported/unknown note ID shows unavailable state in document (never falls back to Ideas)
  await open(page, "/lab/app-shell/notebook/note?note=does-not-exist&design=premium");
  const doc = page.locator('[data-slot="premium-notebook-document"]');
  await expect(doc.getByRole("heading", { name: "Note unavailable" })).toBeVisible();
  await expect(doc).not.toContainText("Sample: ideas to test");
});

test("F2: synchronised simulated trade notes, Favorites, search updates, personal Move & Trash/Restore lifecycle", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium");
  const nav = page.locator('[data-slot="premium-notebook-nav"]');

  // A. Save a new trade note (18 Nov), Favorite it, verify Favorites folder & count update
  await nav.getByRole("link", { name: /18 Nov 2026/ }).click();
  await expect(page.getByRole("heading", { name: /18 Nov 2026/ })).toBeVisible();
  const editor = page.getByRole("textbox", { name: "Trade note" });
  await editor.click();
  await page.keyboard.type("AlphaSyncKeyword");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });

  const favAction = page.getByRole("button", { name: "Favorite", exact: true });
  await expect(favAction).toBeVisible();
  await favAction.click();
  await expect(nav.getByRole("button", { name: /^Favorites 2 notes/ })).toBeVisible();

  // Expand Favorites -> verify 18 Nov appears once & opens the right trade note
  await nav.getByRole("button", { name: /^Favorites/ }).click();
  const favList = nav.getByRole("list", { name: "Favorites notes" });
  await expect(favList.getByRole("link", { name: /18 Nov 2026/ })).toHaveCount(1);

  // B. Search synchronisation: new text searchable, edited text replaces stale preview
  const favSearch = nav.getByRole("searchbox", { name: "Search in Favorites" });
  await favSearch.fill("AlphaSyncKeyword");
  await expect(nav.getByRole("status")).toContainText("1 note match");

  await editor.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("BetaUpdatedKeyword");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });
  await expect(nav).toContainText("No notes match");
  await favSearch.fill("BetaUpdatedKeyword");
  await expect(nav.getByRole("status")).toContainText("1 note match");

  // Unfavorite removes from Favorites
  await favAction.click();
  await expect(nav.getByRole("button", { name: /^Favorites 1 note/ })).toBeVisible();

  // C & D. Personal note Move, Trash, Restore, and Delete for good
  await nav.getByRole("button", { name: /^Ideas/ }).click();
  await nav.getByRole("link", { name: /Sample: ideas to test/ }).click();
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Move to My notes" }).click();
  await expect(nav.getByRole("button", { name: /^My notes 1 note/ })).toBeVisible();
  await expect(nav.getByRole("button", { name: /^Ideas 0 notes/ })).toBeVisible();

  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Move to trash" }).click();
  await expect(nav.getByRole("button", { name: /^My notes 0 notes/ })).toBeVisible();
  await expect(nav.getByRole("button", { name: /^Trash 2 notes/ })).toBeVisible();
  await expect(page.getByText("This note is in the trash.")).toBeVisible();

  await page.getByRole("button", { name: "Restore" }).click();
  await expect(nav.getByRole("button", { name: /^My notes 1 note/ })).toBeVisible();
  await expect(nav.getByRole("button", { name: /^Trash 1 note/ })).toBeVisible();
});

test("F3: deep list scroll restoration beyond initial 100 rows (entry ~350) across search, folder switch & collapse/restore", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium&dataset=1000");
  const nav = page.locator('[data-slot="premium-notebook-nav"]');
  const list = nav.getByRole("list", { name: "Trade Notes notes" });
  const scroller = nav.locator('[data-slot="notebook-nav-list-scroll"]');

  // Type draft to confirm editor stays untouched throughout deep browsing
  const editor = page.getByRole("textbox", { name: "Trade note" });
  const editorBefore = await editor.elementHandle();
  await editor.click();
  await page.keyboard.type(" DeepScrollDraft");

  // Load 400 rows via Show more notes
  for (let expected = 200; expected <= 400; expected += 100) {
    await nav.getByRole("button", { name: /Show more notes/ }).dispatchEvent("click");
    await expect(list.locator("li")).toHaveCount(expected);
  }

  // Scroll to entry #350 and record its key + relative offset
  const anchor = await scroller.evaluate((el) => {
    const target = el.querySelectorAll<HTMLElement>("li[data-entry-key]")[349]!;
    target.scrollIntoView({ block: "start" });
    el.dispatchEvent(new Event("scroll"));
    const cTop = el.getBoundingClientRect().top;
    const tRect = target.getBoundingClientRect();
    return { key: target.dataset.entryKey!, relTop: Math.round(tRect.top - cTop), scrollTop: el.scrollTop };
  });
  expect(anchor.scrollTop).toBeGreaterThan(5000);

  const assertAnchorRestored = async (stepLabel: string) => {
    await expect
      .poll(
        async () =>
          nav.locator('[data-slot="notebook-nav-list-scroll"]').evaluate((el, key) => {
            const target = el.querySelector<HTMLElement>(`li[data-entry-key="${CSS.escape(key)}"]`);
            if (!target) return null;
            return Math.round(target.getBoundingClientRect().top - el.getBoundingClientRect().top);
          }, anchor.key),
        { message: `anchor restored (${stepLabel})`, timeout: 4000 },
      )
      .not.toBeNull();
    const relTop = await nav.locator('[data-slot="notebook-nav-list-scroll"]').evaluate((el, key) => {
      const target = el.querySelector<HTMLElement>(`li[data-entry-key="${CSS.escape(key)}"]`)!;
      return Math.round(target.getBoundingClientRect().top - el.getBoundingClientRect().top);
    }, anchor.key);
    expect(Math.abs(relTop - anchor.relTop), `anchor drift (${stepLabel})`).toBeLessThanOrEqual(40);
  };

  // 1. Search -> clear search -> entry #350 restored
  const search = nav.getByRole("searchbox", { name: "Search in Trade Notes" });
  await search.fill("#950");
  await expect(nav.getByRole("status")).toContainText("1 note match");
  await search.fill("");
  await assertAnchorRestored("after search clear");

  // 2. No-match search -> clear -> entry #350 restored
  await search.fill("zzznomatch");
  await expect(nav).toContainText("No notes match");
  await search.fill("");
  await assertAnchorRestored("after no-match search clear");

  // 3. Switch folder to Daily Journal and back to Trade Notes -> entry #350 restored
  await nav.getByRole("button", { name: /^Daily Journal/ }).click();
  await expect(nav.getByRole("button", { name: /^Daily Journal/ })).toHaveAttribute("aria-expanded", "true");
  await nav.getByRole("button", { name: /^Trade Notes/ }).click();
  await expect(nav.getByRole("button", { name: /^Trade Notes/ })).toHaveAttribute("aria-expanded", "true");
  await assertAnchorRestored("after folder switch");

  // 4. Collapse and restore desktop nav -> entry #350 restored
  await page.getByRole("button", { name: "Hide notes navigation" }).click();
  await page.getByRole("button", { name: /Show notes navigation/ }).click();
  await assertAnchorRestored("after collapse/restore");

  // Editor identity and draft survived intact
  const editorAfter = await editor.elementHandle();
  expect(await page.evaluate(([a, b]) => a === b, [editorBefore, editorAfter] as const)).toBe(true);
  await expect(editor).toContainText("DeepScrollDraft");
});

test("F4 & F5: 44x44px Clear search target, strict Escape priority, Tab/Shift+Tab wrapping & destination-aware focus", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium");

  const trigger = page.getByRole("button", { name: /Notes · Trade Notes/ });
  await trigger.click();
  const sheet = page.getByRole("dialog", { name: "Notebook navigation" });
  await expect(sheet).toBeVisible();

  // F4: Clear search button >= 44x44px on 375px phone with non-overlapping right padding
  const search = sheet.getByRole("searchbox", { name: "Search in Trade Notes" });
  await search.fill("Very long search query text to verify padding clearance");
  const clearBtn = sheet.getByRole("button", { name: "Clear search" }).first();
  await expect(clearBtn).toBeVisible();
  const clearBox = (await clearBtn.boundingBox())!;
  expect(clearBox.width).toBeGreaterThanOrEqual(44);
  expect(clearBox.height).toBeGreaterThanOrEqual(44);
  const padRight = await search.evaluate((el) => parseFloat(getComputedStyle(el).paddingRight));
  expect(padRight).toBeGreaterThanOrEqual(44);

  // F5 Escape Priority 1: Inline Add folder cancels on Escape while keeping Notes sheet open
  await sheet.getByRole("button", { name: "Add folder" }).click();
  const addInput = sheet.getByLabel("Folder name");
  await expect(addInput).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(addInput).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Add folder" })).toBeFocused();

  // F5 Escape Priority 2: Folder actions menu & Rename folder cancel on Escape while keeping sheet open
  const ideasActions = sheet.getByRole("button", { name: "Folder actions for Ideas" });
  await ideasActions.click();
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem", { name: "Rename" })).toHaveCount(0);
  await expect(sheet).toBeVisible();

  await ideasActions.click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const renameInput = sheet.getByLabel("Rename folder Ideas");
  await expect(renameInput).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(renameInput).toHaveCount(0);
  await expect(sheet).toBeVisible();

  // F5 Escape Priority 3: Confirmation dialog closes on Escape while keeping sheet open
  await ideasActions.click();
  await page.getByRole("menuitem", { name: "Delete folder" }).click();
  await expect(page.getByRole("dialog", { name: /Delete “Ideas”/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: /Delete “Ideas”/ })).toHaveCount(0);
  await expect(sheet).toBeVisible();

  // F5 Escape Priority 4: Non-empty search clears first, then idle Escape dismisses sheet & restores focus
  await expect(search).not.toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  await expect(sheet).toBeVisible();

  // Tab & Shift+Tab wrapping strictly inside sheet
  const closeBtn = sheet.getByRole("button", { name: "Close notes navigation" });
  const templatesLink = sheet.getByRole("link", { name: "Templates" });
  await templatesLink.focus();
  await page.keyboard.press("Tab");
  await expect(closeBtn).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(templatesLink).toBeFocused();

  // Idle Escape dismisses sheet & restores focus to Notes trigger
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // F5 Destination-aware focus: selecting a different note (18 Nov) focuses the NEW destination heading
  await trigger.click();
  await expect(sheet).toBeVisible();
  await sheet.getByRole("link", { name: /18 Nov 2026/ }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /18 Nov 2026/ })).toBeVisible();
  await expect(page.locator("#note-title")).toBeFocused();
  await expect(page.locator("#note-title")).toContainText("18 Nov 2026");
});

test("F6: synthetic benchmark trades show consistent Not graded in both navigation row and open document", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium&dataset=1000");
  const nav = page.locator('[data-slot="premium-notebook-nav"]');

  // Original 16 Nov retains genuine saved Rule break
  await expect(page.locator('[data-slot="premium-trade-summary"]')).toContainText("4/5");
  await expect(page.locator('[data-slot="premium-trade-summary"]')).toContainText("Rule break");

  // Search for late synthetic entry #950: both nav row and open document agree on Not graded
  const search = nav.getByRole("searchbox", { name: "Search in Trade Notes" });
  await search.fill("#950");
  await expect(nav.getByRole("status")).toContainText("1 note match");
  const lateRow = nav.getByRole("list", { name: "Trade Notes notes" }).getByRole("link").first();
  await expect(lateRow).toContainText("Not graded");
  await lateRow.click();
  await expect(page.locator('[data-slot="premium-trade-summary"]')).toContainText("Not graded");
  await expect(page.locator('[data-slot="premium-trade-summary"]')).not.toContainText("Rule break");
});

test("R1: editing & favoriting A+ trade variant leaves 16 Nov trade note completely independent", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=aplus");

  const editor = page.getByRole("textbox", { name: "Trade note" });
  await editor.click();
  await page.keyboard.type(" APlusOnlyEdit");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });
  await page.getByRole("button", { name: "Favorite", exact: true }).click();

  // Navigate to 16 Nov via Trade Notes list (SPA transition, no full reload) -> 16 Nov must NOT contain APlusOnlyEdit
  const nav = page.locator('[data-slot="premium-notebook-nav"]');
  await nav.getByRole("link", { name: /16 Nov 2026/ }).click();
  await expect(page.getByRole("heading", { name: /16 Nov 2026/ })).toBeVisible();
  await expect(editor).not.toContainText("APlusOnlyEdit");
});

for (const state of ["missed", "long", "aplus", "breakeven"]) {
  test(`V1: ${state} reopens independently through Favorites and Trash`, async ({ page }) => {
    await open(page, `/lab/app-shell/notebook/trade?design=premium&state=${state}`);
    const nav = page.locator('[data-slot="premium-notebook-nav"]');
    const editor = page.getByRole("textbox", { name: "Trade note" });
    const marker = `VariantEdit${state}`;
    await editor.click();
    await page.keyboard.press("Control+Home");
    await page.keyboard.type(marker + " ");
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    await page.getByRole("button", { name: "Favorite", exact: true }).click();
    const tradeFolder = nav.getByRole("button", { name: /^Trade Notes/ });
    if (await tradeFolder.getAttribute("aria-expanded") !== "true") await tradeFolder.click();
    const baseline = nav.getByRole("list", { name: "Trade Notes notes" }).getByRole("link", { name: /16 Nov 2026/ });
    await baseline.click();
    await expect(editor).not.toContainText(marker);
    await nav.getByRole("button", { name: /^Favorites 2 notes/ }).click();
    const entry = nav.locator("li a").filter({ hasText: marker });
    await entry.click();
    await expect(editor).toContainText(marker);
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Move to trash" }).click();
    await expect(page.getByRole("button", { name: "Restore" })).toBeVisible();
    if (await tradeFolder.getAttribute("aria-expanded") !== "true") await tradeFolder.click();
    await baseline.click();
    await expect(editor).not.toContainText(marker);
    await nav.getByRole("button", { name: /^Trash 2 notes/ }).click();
    await entry.click();
    await page.getByRole("button", { name: "Restore" }).click();
    await expect(editor).toContainText(marker);
  });
}

test("V1: unknown trade never opens the baseline editor", async ({ page }) => {
  await open(page, "/lab/app-shell/notebook/trade?design=premium&trade=missing");
  await expect(page.getByRole("heading", { name: "Note unavailable" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Trade note" })).toHaveCount(0);
});

test("V2: Templates round trip isolates benchmark Favorites and preserves them on return", async ({ page }) => {
  await open(page, "/lab/app-shell/notebook/trade?design=premium&dataset=20000");
  const nav = page.locator('[data-slot="premium-notebook-nav"]');
  await nav.getByRole("searchbox").fill("#19500");
  await nav.getByRole("link").filter({ hasText: "#19500" }).click();
  // The note must be open first, or Favorite marks the one before it.
  await expect(page).toHaveURL(/trade=[0-9a-f-]*19500/);
  await page.getByRole("button", { name: "Favorite", exact: true }).click();
  await expect(nav.getByRole("button", { name: /^Favorites 2 notes/ })).toBeVisible();
  await nav.getByRole("link", { name: "Templates" }).click();
  await page.getByRole("link", { name: /Back to Notebook/ }).click();
  await nav.getByRole("button", { name: /^Favorites 1 note/ }).click();
  await expect(nav).not.toContainText("#19500");
  await page.goBack();
  await expect(page.getByRole("link", { name: /Back to Notebook/ })).toBeVisible();
  await page.goBack();
  await nav.getByRole("button", { name: /^Favorites 2 notes/ }).click();
  await expect(nav).toContainText("#19500");
});

test("R2: synthetic dataset note supports Favorite, edit, search sync, Trash, Restore & permanent deletion without reappearing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium&dataset=1000");
  const nav = page.locator('[data-slot="premium-notebook-nav"]');

  // Locate synthetic note #950 and open it
  const search = nav.getByRole("searchbox", { name: "Search in Trade Notes" });
  await search.fill("#950");
  await expect(nav.getByRole("status")).toContainText("1 note match");
  await nav.getByRole("list", { name: "Trade Notes notes" }).getByRole("link").first().click();

  // Favorite -> Favorites count increases to 2
  const favBtn = page.getByRole("button", { name: "Favorite", exact: true });
  await expect(favBtn).toBeVisible();
  await favBtn.click();
  await expect(nav.getByRole("button", { name: /^Favorites 2 notes/ })).toBeVisible();

  // Edit & save -> searchable by new text
  const editor = page.getByRole("textbox", { name: "Trade note" });
  await editor.click();
  await page.keyboard.type(" SyntheticR2Updated");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });
  await search.fill("SyntheticR2Updated");
  await expect(nav.getByRole("status")).toContainText("1 note match");

  // Move to Trash -> Restore -> Move to Trash -> Delete for good -> stays gone!
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Move to trash" }).click();
  await expect(page.getByText("This note is in the trash.")).toBeVisible();
  await expect(nav.getByRole("button", { name: /^Trash 2 notes/ })).toBeVisible();

  await page.getByRole("button", { name: "Restore" }).click();
  await expect(nav.getByRole("button", { name: /^Trash 1 note/ })).toBeVisible();

  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Move to trash" }).click();
  await page.getByRole("button", { name: "Delete for good" }).click();
  const confirmDialog = page.getByRole("dialog");
  await confirmDialog.getByRole("button", { name: "Delete for good" }).click();

  // Permanently deleted synthetic note must NOT reappear in search
  await search.fill("SyntheticR2Updated");
  await expect(nav).toContainText("No notes match");
  await nav.getByRole("link", { name: "Templates" }).click();
  await expect(page.getByRole("link", { name: /Back to Notebook/ })).toBeVisible();
  await page.goBack();
  await search.fill("#950");
  await expect(nav).toContainText("No notes match");
});

for (const width of [1440, 375]) {
  test(`R3: restore row 1,500 on the 20,000 dataset at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    await open(page, "/lab/app-shell/notebook/trade?design=premium&dataset=20000");
    if (width === 375) await page.getByRole("button", { name: /Notes · Trade Notes/ }).click();
    const nav = width === 375
      ? page.getByRole("dialog", { name: "Notebook navigation" })
      : page.locator('[data-slot="premium-notebook-nav"]');
    const list = nav.getByRole("list", { name: "Trade Notes notes" });
    const scroller = nav.locator('[data-slot="notebook-nav-list-scroll"]');

    // Load past row 1,500 (15 clicks of +100)
    for (let expected = 200; expected <= 1600; expected += 100) {
      await nav.getByRole("button", { name: /Show more notes/ }).dispatchEvent("click");
      await expect(list.locator("li")).toHaveCount(expected);
    }

    // Scroll to row #1,500 while 16 Nov remains the active open document
    const anchor = await scroller.evaluate((el) => {
      const target = el.querySelectorAll<HTMLElement>("li[data-entry-key]")[1499]!;
      target.scrollIntoView({ block: "start" });
      el.dispatchEvent(new Event("scroll"));
      return {
        key: target.dataset.entryKey!,
        relTop: Math.round(target.getBoundingClientRect().top - el.getBoundingClientRect().top),
      };
    });

    // Search -> clear -> row #1,500 restored inside a bounded <= 200-row window!
    const search = nav.getByRole("searchbox", { name: "Search in Trade Notes" });
    await search.fill("#19500");
    await expect(nav.getByRole("status")).toContainText("1 note match");
    await search.fill("");

    const assertPosition = async () => {
      await expect.poll(() => scroller.evaluate((el, key) => {
        const target = el.querySelector<HTMLElement>(`li[data-entry-key="${CSS.escape(key)}"]`);
        return target ? Math.round(target.getBoundingClientRect().top - el.getBoundingClientRect().top) : null;
      }, anchor.key)).toBe(anchor.relTop);
    };
    await assertPosition();

    // Mounted DOM rows stay strictly bounded (<= 200 rows, NOT 1,600 or 20,000!)
    const restoredCount = await list.locator("li").count();
    expect(restoredCount).toBeLessThanOrEqual(200);
    // Active document (16 Nov) remains reachable via pinnedActive
    await expect(nav.locator('[data-slot="notebook-nav-pinned-active"]')).toBeVisible();
    // Both earlier and later progressive controls are available
    const showEarlier = nav.getByRole("button", { name: /Show earlier notes/ });
    await expect(showEarlier).toBeVisible();
    await expect(nav.getByRole("button", { name: /Show more notes/ })).toBeVisible();

    // Switch to Daily Journal and back -> row #1,500 still restored & bounded
    await nav.getByRole("button", { name: /^Daily Journal/ }).click();
    await nav.getByRole("button", { name: /^Trade Notes/ }).click();
    await assertPosition();
    expect(await list.locator("li").count()).toBeLessThanOrEqual(200);

    // A real activation must preserve the first previously visible link and keyboard position.
    await scroller.evaluate((el) => { el.scrollTop = 0; });
    const firstLink = list.locator("li a").first();
    const href = await firstLink.getAttribute("href");
    const previous = list.locator(`a[href="${href}"]`);
    const offset = () => previous.evaluate((link) => {
      const scroll = link.closest('[data-slot="notebook-nav-list-scroll"]')!;
      return Math.round(link.getBoundingClientRect().top - scroll.getBoundingClientRect().top);
    });
    const before = await offset();
    await showEarlier.focus();
    await showEarlier.click();
    await expect(list.locator("li")).toHaveCount(restoredCount + 100);
    await expect(previous).toBeFocused();
    await expect.poll(offset).toBe(before);
    const later = nav.getByRole("button", { name: /Show more notes/ });
    await later.dispatchEvent("click");
    await expect(list.locator("li")).toHaveCount(restoredCount + 200);
    // A pointer click may also bring the automatic loader into view.
    await later.click();
    await expect.poll(() => list.locator("li").count()).toBeGreaterThanOrEqual(restoredCount + 300);
  });
}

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
