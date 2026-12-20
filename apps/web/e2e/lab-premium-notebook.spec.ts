import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./settled";

const THEMES = ["midnight", "marble"] as const;
const VIEWS = ["trade", "trade-empty", "note", "session", "trash", "day", "recap", "weekly", "templates"] as const;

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

test("F4 switch-off isolation: default Notebook does not activate S3A and keeps original mobile Back link classes", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, "/lab/app-shell/notebook/trade");
  await expect(page.locator('[data-slot="premium-trade-summary"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="premium-editor-toolbar"]')).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Note summary" })).toBeVisible();
  const backLink = page.getByRole("link", { name: /Back to Trade Notes/ });
  await expect(backLink).toBeVisible();
  const cls = (await backLink.getAttribute("class")) ?? "";
  expect(cls).not.toContain("max-sm:min-h-11");
  expect(cls).not.toContain("pointer-coarse:min-h-11");
});

test("all nine Notebook views render in S3A premium with N-2 consistent controls and fixture-only links", async ({ page }) => {
  for (const view of VIEWS) {
    await open(page, `/lab/app-shell/notebook/${view}?design=premium`);
    await expect(page.locator("html")).toHaveAttribute("data-design", "premium");
    if (view === "templates") {
      await expect(page.getByRole("link", { name: /Back to Notebook/ })).toHaveAttribute("href", /\/lab\/app-shell\/notebook\/trade\?design=premium/);
    } else {
      await expect(page.locator('[data-slot="premium-notebook-document"]')).toBeVisible();
      await expect(page.getByRole("button", { name: /Privacy/ })).toBeVisible();
      const escaped = await page.evaluate(() => {
        const main = document.querySelector("main");
        if (!main) return [];
        return [...main.querySelectorAll<HTMLAnchorElement>("a[href]")]
          .map((a) => a.getAttribute("href") ?? "")
          .filter((h) => h.startsWith("/notebook") || h.startsWith("/trades") || h.startsWith("/grade") || h.startsWith("/models") || h === "/today");
      });
      expect(escaped, `Escaped signed-in links on ${view}`).toEqual([]);
    }
  }
});

test("F1: stable single Template button opens on first click, Enter and Space from idle and restores focus", async ({ page }) => {
  await open(page, "/lab/app-shell/notebook/trade?design=premium");
  const templateBtn = page.getByRole("button", { name: "Template", exact: true });
  await expect(templateBtn).toHaveCount(1);

  // 1. Single pointer click from idle opens dialog immediately.
  await templateBtn.click();
  const dialog = page.getByRole("dialog", { name: "Choose template" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(templateBtn).toBeFocused();

  // 2. Keyboard Enter from idle opens dialog immediately.
  await templateBtn.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(templateBtn).toBeFocused();

  // 3. Keyboard Space from idle opens dialog immediately.
  await templateBtn.press("Space");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  // 4. Activating Template while already editing keeps draft intact.
  const editor = page.getByRole("textbox", { name: "Trade note" });
  await editor.click();
  await page.keyboard.type(" Keep this text");
  await templateBtn.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editor).toContainText("Keep this text");

  // 5. Repeat on unwritten trade note ("Use a template").
  await open(page, "/lab/app-shell/notebook/trade-empty?design=premium");
  const useTemplateBtn = page.getByRole("button", { name: "Use a template", exact: true });
  await expect(useTemplateBtn).toHaveCount(1);
  await useTemplateBtn.click();
  await expect(page.getByRole("dialog", { name: "Choose template" })).toBeVisible();
});

test("F2: functional mobile Back navigation opens real Trade Notes list, switches notes, and supports browser Back/Forward", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium");

  // Click Back to Trade Notes -> actual note list becomes visible.
  await page.getByRole("link", { name: /Back to Trade Notes/ }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/notebook\/trade\?folder=.*design=premium/);
  const list = page.getByRole("list", { name: "Trade Notes notes" });
  await expect(list).toBeVisible();

  // Select the unwritten 19 Nov trade note -> opens trade-empty inside /lab/*.
  await list.getByRole("link", { name: /19 Nov 2026/ }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/notebook\/trade-empty\?design=premium/);
  await expect(page.getByRole("heading", { name: /19 Nov 2026/ })).toBeVisible();

  // Browser Back returns to the Trade Notes list; Forward returns to 19 Nov.
  await page.goBack();
  await expect(list).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { name: /19 Nov 2026/ })).toBeVisible();

  // Return to list via Back link and open 16 Nov populated trade note.
  await page.getByRole("link", { name: /Back to Trade Notes/ }).click();
  await expect(list).toBeVisible();
  await list.getByRole("link", { name: /16 Nov 2026/ }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/notebook\/trade\?design=premium/);
  await expect(page.getByRole("heading", { name: /16 Nov 2026/ })).toBeVisible();

  // Representative day & recap navigation stays inside /lab/* with ?design=premium.
  await open(page, "/lab/app-shell/notebook/recap?design=premium");
  await page.getByRole("link", { name: "Open the day journal" }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/notebook\/day.*design=premium/);
});

test("F3: toolbar and save-error / conflict layout never overlap or overflow across viewports", async ({ page }) => {
  const viewports = [
    { width: 375, height: 812 },
    { width: 959, height: 800 },
    { width: 960, height: 800 },
    { width: 1024, height: 768 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ];

  for (const saveMode of ["error", "conflict"] as const) {
    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await open(page, `/lab/app-shell/notebook/trade?design=premium&save=${saveMode}`);
      const editor = page.getByRole("textbox", { name: "Trade note" });
      await editor.click();
      await page.keyboard.type(" x");

      const errorRow = page.locator('[data-slot="premium-editor-error-row"]');
      await expect(errorRow).toBeVisible({ timeout: 3000 });
      if (saveMode === "conflict") {
        await expect(errorRow.getByRole("button", { name: "Reload" })).toBeVisible();
      }

      // Assert zero document & toolbar horizontal overflow and zero bounding-rect collision.
      const metrics = await page.evaluate(() => {
        const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const tb = document.querySelector<HTMLElement>('[data-slot="premium-editor-toolbar"]');
        const tbOverflow = tb ? tb.scrollWidth - tb.clientWidth : 0;
        const err = document.querySelector<HTMLElement>('[data-slot="premium-editor-error-row"]');
        const fmt = tb?.querySelector<HTMLElement>('[role="toolbar"]');
        const tmpl = [...(tb?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find((b) => b.textContent?.includes("Template"));
        const fmtRect = fmt?.getBoundingClientRect() ?? null;
        const tmplRect = tmpl?.getBoundingClientRect() ?? null;
        const errRect = err?.getBoundingClientRect() ?? null;
        return { docOverflow, tbOverflow, fmtRect, tmplRect, errRect };
      });
      expect(metrics.docOverflow, `docOverflow ${saveMode}@${vp.width}`).toBeLessThanOrEqual(0);
      expect(metrics.tbOverflow, `tbOverflow ${saveMode}@${vp.width}`).toBeLessThanOrEqual(0);
      if (metrics.fmtRect && metrics.tmplRect) {
        expect(metrics.fmtRect.right, `format-template collision ${saveMode}@${vp.width}`).toBeLessThanOrEqual(metrics.tmplRect.left + 1);
      }
      if (metrics.fmtRect && metrics.errRect) {
        expect(metrics.errRect.top, `error-format collision ${saveMode}@${vp.width}`).toBeGreaterThanOrEqual(metrics.fmtRect.bottom - 1);
      }
    }
  }
});

test("F5: mobile editing at 375x812 preserves document visual position on focus and blur in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const theme of THEMES) {
    await open(page, "/lab/app-shell/notebook/trade?design=premium", theme);
    const editor = page.getByRole("textbox", { name: "Trade note" });
    const toolbarWrap = page.locator('[data-slot="premium-editor-toolbar"]');

    const idleY = (await editor.boundingBox())!.y;
    await editor.click();
    await expect(toolbarWrap).toHaveAttribute("data-editing", "true");
    const editY = (await editor.boundingBox())!.y;
    expect(Math.abs(editY - idleY), `Mobile focus jump in ${theme}`).toBeLessThanOrEqual(2);

    // Blur by clicking the note title heading -> document position stays stable.
    await page.locator("#note-title").click();
    await expect(toolbarWrap).toHaveAttribute("data-editing", "false");
    const blurY = (await editor.boundingBox())!.y;
    expect(Math.abs(blurY - idleY), `Mobile blur jump in ${theme}`).toBeLessThanOrEqual(2);
  }
});

test("F6: genuine sticky-clearance verification on long document across header breakpoints and 200% zoom", async ({ page }) => {
  const viewports = [
    { width: 375, height: 812, mobileHeader: true },
    { width: 767, height: 800, mobileHeader: true },
    { width: 768, height: 800, mobileHeader: false },
    { width: 959, height: 800, mobileHeader: false },
    { width: 960, height: 800, mobileHeader: false },
    { width: 1024, height: 768, mobileHeader: false },
    { width: 1280, height: 800, mobileHeader: false },
    { width: 1440, height: 900, mobileHeader: false },
  ];

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await open(page, "/lab/app-shell/notebook/trade?design=premium&state=long");
    const editor = page.getByRole("textbox", { name: "Trade note" });
    await editor.click();

    // Scroll down to activate sticky positioning and measure actual header vs toolbar rects.
    await page.evaluate(() => window.scrollTo(0, 650));
    await page.waitForTimeout(100);
    const check = await page.evaluate((isMobile) => {
      const tb = document.querySelector<HTMLElement>('[data-slot="premium-editor-toolbar"]');
      const header = isMobile
        ? document.querySelector<HTMLElement>('[data-slot="top-bar"]')
        : document.querySelector<HTMLElement>("main [data-stuck], main .md\\:sticky");
      return {
        tbTop: tb?.getBoundingClientRect().top ?? -1,
        headerBottom: header?.getBoundingClientRect().bottom ?? -1,
        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    }, vp.mobileHeader);

    expect(check.docOverflow, `overflow@${vp.width}`).toBeLessThanOrEqual(0);
    expect(check.tbTop, `toolbar overlapped header@${vp.width}`).toBeGreaterThanOrEqual(check.headerBottom - 2);
    expect(check.tbTop - check.headerBottom, `excessive gap above sticky toolbar@${vp.width}`).toBeLessThanOrEqual(24);
  }

  // 200% zoom equivalent check (720px CSS viewport at 1440px desktop scale).
  await page.setViewportSize({ width: 720, height: 450 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=long");
  await page.getByRole("textbox", { name: "Trade note" }).click();
  await page.evaluate(() => window.scrollTo(0, 500));
  await page.waitForTimeout(100);
  const zoomCheck = await page.evaluate(() => {
    const tb = document.querySelector<HTMLElement>('[data-slot="premium-editor-toolbar"]');
    const topBar = document.querySelector<HTMLElement>('[data-slot="top-bar"]');
    return {
      tbTop: tb?.getBoundingClientRect().top ?? -1,
      headerBottom: topBar?.getBoundingClientRect().bottom ?? -1,
      docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(zoomCheck.docOverflow).toBeLessThanOrEqual(0);
  expect(zoomCheck.tbTop).toBeGreaterThanOrEqual(zoomCheck.headerBottom - 2);
});

test("F7: slow first save with in-flight typing, immediate Favorite, fail-once recovery, conflict & editor identity", async ({ page }) => {
  // A. Slow first save + additional typing while save is in flight -> 1 noteId, monotonic rev, same editor mounted.
  await open(page, "/lab/app-shell/notebook/trade-empty?design=premium&save=slow");
  const editor = page.getByRole("textbox", { name: "Trade note" });
  const beforeHandle = await editor.elementHandle();
  await editor.click();
  await page.keyboard.type("First part");
  await expect(page.getByRole("status").filter({ hasText: "Saving…" })).toBeVisible({ timeout: 2500 });
  // Type again while first save is in flight.
  await page.keyboard.type(" second part");
  const simHost = page.locator("[data-sim-note-id]");
  await expect(simHost).toHaveAttribute("data-sim-save-count", "2", { timeout: 5000 });
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 4000 });
  await expect(editor).toContainText("First part second part");

  const noteId = await simHost.getAttribute("data-sim-note-id");
  expect(noteId).toBeTruthy();
  expect(Number(await simHost.getAttribute("data-sim-save-count"))).toBeGreaterThanOrEqual(2);
  expect(Number(await simHost.getAttribute("data-sim-rev"))).toBeGreaterThanOrEqual(2);
  const afterHandle = await editor.elementHandle();
  const sameEl = await page.evaluate(([a, b]) => a === b, [beforeHandle, afterHandle] as const);
  expect(sameEl).toBe(true);

  // B. Immediate Favorite after creation targets the exact created noteId and latest rev.
  const favBtn = page.getByRole("button", { name: "Favorite" });
  await expect(favBtn).toBeVisible();
  await favBtn.click();
  await expect(simHost).toHaveAttribute("data-sim-last-fav-id", noteId!);
  expect(Number(await simHost.getAttribute("data-sim-last-fav-rev"))).toBeGreaterThanOrEqual(1);
  await expect(editor).toContainText("First part second part");

  // C. Recoverable fail-once network error -> draft survives, retry succeeds without duplicate note.
  await open(page, "/lab/app-shell/notebook/trade-empty?design=premium&save=fail-once");
  await expect(page.getByRole("button", { name: "Favorite" })).toHaveCount(0);
  await editor.click();
  await page.keyboard.type("Transient failure draft");
  await expect(page.getByRole("status").filter({ hasText: /didn't save/ })).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("button", { name: "Favorite" })).toHaveCount(0);
  await page.keyboard.type(" recovered");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("button", { name: "Favorite" })).toBeVisible();
  expect(Number(await simHost.getAttribute("data-sim-save-count"))).toBe(1);
  expect(Number(await simHost.getAttribute("data-sim-rev"))).toBe(1);

  // D. Revision conflict keeps text intact and does not silently overwrite.
  await open(page, "/lab/app-shell/notebook/trade?design=premium&save=conflict");
  await editor.click();
  await page.keyboard.type(" Conflict text");
  await expect(page.getByRole("status").filter({ hasText: /changed elsewhere/ })).toBeVisible({ timeout: 3000 });
  await page.keyboard.type(" still here");
  await expect(page.getByRole("status").filter({ hasText: /changed elsewhere/ })).toBeVisible();
  await expect(editor).toContainText("Conflict text still here");

  // E. Editor DOM identity and undo/redo survive formatting, Details expand/collapse, and viewport resize.
  await open(page, "/lab/app-shell/notebook/trade?design=premium");
  const idBefore = await editor.elementHandle();
  await editor.click();
  await page.keyboard.type(" UndoCheck");
  await page.keyboard.press("Control+a");
  const tb = page.locator('[data-slot="premium-editor-toolbar"]');
  await tb.getByRole("button", { name: "Bold" }).click();
  await expect(editor.locator("strong").first()).toBeVisible();
  await page.locator('[data-slot="premium-trade-summary"]').getByRole("button", { name: "Details" }).click();
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('[data-slot="premium-trade-summary"]').getByRole("button", { name: "Hide details" }).click();
  const idAfter = await editor.elementHandle();
  expect(await page.evaluate(([a, b]) => a === b, [idBefore, idAfter] as const)).toBe(true);
  await editor.click();
  const undoBtn = tb.getByRole("button", { name: "Undo" });
  if (await undoBtn.isVisible()) {
    await undoBtn.click();
  } else {
    await tb.getByRole("button", { name: "More formatting options" }).click();
    await page.getByRole("menuitem", { name: "Undo" }).click();
  }
  await expect(editor.locator("strong")).toHaveCount(0);
});

test("F1 & F3 trade summary states and Privacy accessible labels", async ({ page }) => {
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=unavailable");
  const summary = page.locator('[data-slot="premium-trade-summary"]');
  await expect(summary).toContainText("Grade unavailable");
  await expect(summary).not.toContainText("Not graded");
  await expect(summary.getByRole("link", { name: /^Grade/ })).toHaveCount(0);

  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=missed");
  await expect(summary).toContainText("Not taken");
  await expect(summary).not.toContainText("No R");
  await expect(summary).not.toContainText("0.00R");

  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=no-r");
  await expect(summary).toContainText("No R");
  await expect(summary).not.toContainText("0.00R");

  await open(page, "/lab/app-shell/notebook/trade?design=premium&summary=open");
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(summary).toContainText("−1.05R");
  await expect(summary).not.toContainText("$");
  await expect(summary.locator('[aria-label="Monetary result hidden"]')).toHaveCount(1);
  await expect(summary.locator('[aria-label="Lots hidden"]')).toHaveCount(1);
});

for (const theme of THEMES) {
  test(`axe: zero WCAG 2.1 AA violations on S3A trade, trade-empty and unavailable in ${theme}`, async ({ page }) => {
    for (const path of [
      "/lab/app-shell/notebook/trade?design=premium",
      "/lab/app-shell/notebook/trade?design=premium&summary=open",
      "/lab/app-shell/notebook/trade?design=premium&state=unavailable",
      "/lab/app-shell/notebook/trade-empty?design=premium",
      "/lab/app-shell/notebook/day?design=premium",
    ]) {
      await open(page, path, theme);
      const results = await new AxeBuilder({ page: await settled(page) })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
      expect(summary, `${path} (${theme})`).toEqual([]);
    }
  });
}
