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

async function assertStickyClearance(page: Page, isMobileHeader: boolean, label: string) {
  await expect
    .poll(
      async () =>
        page.evaluate((mobile) => {
          const tb = document.querySelector<HTMLElement>('[data-slot="premium-editor-toolbar"]');
          const header = mobile
            ? document.querySelector<HTMLElement>('[data-slot="top-bar"]')
            : document.querySelector<HTMLElement>("main [data-stuck], main .md\\:sticky");
          if (!tb || !header) return null;
          const tbRect = tb.getBoundingClientRect();
          const hRect = header.getBoundingClientRect();
          return {
            scrollY: window.scrollY,
            tbPos: getComputedStyle(tb).position,
            tbTop: tbRect.top,
            tbHeight: tbRect.height,
            hBottom: hRect.bottom,
            hHeight: hRect.height,
            docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        }, isMobileHeader),
      { timeout: 3000 },
    )
    .not.toBeNull();

  const m = await page.evaluate((mobile) => {
    const tb = document.querySelector<HTMLElement>('[data-slot="premium-editor-toolbar"]')!;
    const header = (mobile
      ? document.querySelector<HTMLElement>('[data-slot="top-bar"]')
      : document.querySelector<HTMLElement>("main [data-stuck], main .md\\:sticky"))!;
    const tbRect = tb.getBoundingClientRect();
    const hRect = header.getBoundingClientRect();
    return {
      scrollY: window.scrollY,
      tbPos: getComputedStyle(tb).position,
      tbTop: tbRect.top,
      tbHeight: tbRect.height,
      hBottom: hRect.bottom,
      hHeight: hRect.height,
      docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  }, isMobileHeader);

  expect(m.scrollY, `page actually scrolled (${label})`).toBeGreaterThanOrEqual(400);
  expect(m.tbPos, `toolbar sticky active (${label})`).toBe("sticky");
  expect(m.tbHeight, `toolbar height > 0 (${label})`).toBeGreaterThan(0);
  expect(m.hHeight, `header height > 0 (${label})`).toBeGreaterThan(0);
  expect(m.docOverflow, `overflow (${label})`).toBeLessThanOrEqual(0);
  expect(m.tbTop, `toolbar overlapped header (${label})`).toBeGreaterThanOrEqual(m.hBottom - 2);
  expect(m.tbTop - m.hBottom, `excessive gap above sticky toolbar (${label})`).toBeLessThanOrEqual(24);
}

test("F4 switch-off isolation: default Notebook does not activate S3A and keeps original mobile Back link classes", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, "/lab/app-shell/notebook/trade");
  await expect(page.locator('[data-slot="premium-trade-summary"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="premium-editor-toolbar"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="premium-notebook-nav"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="premium-notebook-workspace"]')).toHaveCount(0);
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

  await templateBtn.click();
  const dialog = page.getByRole("dialog", { name: "Choose template" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(templateBtn).toBeFocused();

  await templateBtn.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(templateBtn).toBeFocused();

  await templateBtn.press("Space");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  const editor = page.getByRole("textbox", { name: "Trade note" });
  await editor.click();
  await page.keyboard.type(" Keep this text");
  await templateBtn.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editor).toContainText("Keep this text");

  await open(page, "/lab/app-shell/notebook/trade-empty?design=premium");
  const useTemplateBtn = page.getByRole("button", { name: "Use a template", exact: true });
  await expect(useTemplateBtn).toHaveCount(1);
  await useTemplateBtn.click();
  await expect(page.getByRole("dialog", { name: "Choose template" })).toBeVisible();
});

test("F2 & R1: Trade Notes list opens matching trades and exact View trade details destinations (18 Nov, 13 Nov, 16 Nov, 17 Nov, 19 Nov)", async ({ page }) => {
  // Mobile (375px): S3B Notes sheet -> list -> 18 Nov -> View trade details -> 18 Nov trade page.
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium");

  await page.getByRole("button", { name: /Notes · Trade Notes/ }).click();
  const sheet = page.getByRole("dialog", { name: "Notebook navigation" });
  await expect(sheet).toBeVisible();
  const list = sheet.getByRole("list", { name: "Trade Notes notes" });
  await expect(list).toBeVisible();

  await list.getByRole("link", { name: /18 Nov 2026/ }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /18 Nov 2026/ })).toBeVisible();
  const detailsLink = page.locator('[data-slot="premium-trade-summary"]').getByRole("link", { name: /View trade details/ });
  await expect(detailsLink).toHaveAttribute("href", /\/lab\/app-shell\/trade\/18-nov\?design=premium/);
  await detailsLink.click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/trade\/18-nov\?design=premium/);
  await expect(page.getByRole("main")).toContainText(/18 Nov/);

  // Desktop (1440px): verify 13 Nov, 17 Nov, 16 Nov, and 19 Nov from the real Trade Notes list.
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium");
  const desktopList = page.getByRole("list", { name: "Trade Notes notes" });

  for (const check of [
    { listText: /13 Nov 2026/, slug: "13-nov", expectedDay: /13 Nov/ },
    { listText: /17 Nov 2026/, slug: "17-nov", expectedDay: /17 Nov/ },
    { listText: /19 Nov 2026/, slug: "19-nov", expectedDay: /19 Nov/ },
    { listText: /16 Nov 2026/, slug: "16-nov", expectedDay: /16 Nov/ },
  ]) {
    await desktopList.getByRole("link", { name: check.listText }).click();
    await expect(page.getByRole("heading", { name: check.listText })).toBeVisible();
    const tradeLink = page.locator('[data-slot="premium-trade-summary"]').getByRole("link", { name: /View trade details/ });
    await expect(tradeLink).toHaveAttribute("href", new RegExp(`/lab/app-shell/trade/${check.slug}\\?design=premium`));
    await tradeLink.click();
    await expect(page).toHaveURL(new RegExp(`/lab/app-shell/trade/${check.slug}\\?design=premium`));
    await expect(page.getByRole("main")).toContainText(check.expectedDay);
    await page.goBack();
    await expect(page.getByRole("heading", { name: check.listText })).toBeVisible();
  }

  // Representative recap -> day navigation stays in /lab/* with ?design=premium.
  await open(page, "/lab/app-shell/notebook/recap?design=premium");
  await page.getByRole("link", { name: "Open the day journal" }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/notebook\/day.*design=premium/);
});

test("R2: per-trade first-save via Trade Notes list, identity separation, delayed save isolation & fail-once recovery", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium");
  const list = page.getByRole("list", { name: "Trade Notes notes" });
  const simHost = page.locator("[data-sim-scope]");

  // A. Create a simulated note on 18 Nov (unwritten trade outside trade-empty).
  await list.getByRole("link", { name: /18 Nov 2026/ }).click();
  await expect(page.getByRole("heading", { name: /18 Nov 2026/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Favorite", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "More actions" })).toHaveCount(0);

  const editor = page.getByRole("textbox", { name: "Trade note" });
  await editor.click();
  await page.keyboard.type("Trade A 18 Nov note");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("button", { name: "Favorite", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "More actions" })).toBeVisible();

  const noteIdA = await simHost.getAttribute("data-sim-note-id");
  expect(noteIdA).toBeTruthy();
  await page.getByRole("button", { name: "Favorite", exact: true }).click();
  await expect(simHost).toHaveAttribute("data-sim-last-fav-id", noteIdA!);

  // B. Switch to unwritten 13 Nov (trade B) -> must NOT inherit A's text, noteId, rev, or Favorite.
  await list.getByRole("link", { name: /13 Nov 2026/ }).click();
  await expect(page.getByRole("heading", { name: /13 Nov 2026/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Favorite", exact: true })).toHaveCount(0);
  await expect(simHost).not.toHaveAttribute("data-sim-note-id", noteIdA!);
  await expect(editor).not.toContainText("Trade A 18 Nov note");

  await editor.click();
  await page.keyboard.type("Trade B 13 Nov note");
  await expect(simHost).toHaveAttribute("data-sim-note-id", /.+/, { timeout: 3000 });
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });
  const noteIdB = await simHost.getAttribute("data-sim-note-id");
  expect(noteIdB).toBeTruthy();
  expect(noteIdB).not.toBe(noteIdA);

  // Returning to A preserves A's simulated note & identity.
  await list.getByRole("link", { name: /18 Nov 2026/ }).click();
  await expect(page.getByRole("heading", { name: /18 Nov 2026/ })).toBeVisible();
  await expect(simHost).toHaveAttribute("data-sim-note-id", noteIdA!);
  await expect(editor).toContainText("Trade A 18 Nov note");

  // C. Delayed slow save on A while navigating to B must NOT leak into B.
  await open(page, "/lab/app-shell/notebook/trade?trade=00000000-0000-4000-9000-000000000011&design=premium&save=slow");
  await expect(page.getByRole("heading", { name: /18 Nov 2026/ })).toBeVisible();
  await editor.click();
  await page.keyboard.type("Delayed A text");
  await expect(page.getByRole("status").filter({ hasText: "Saving…" })).toBeVisible({ timeout: 2500 });
  await list.getByRole("link", { name: /13 Nov 2026/ }).click();
  await expect(page.getByRole("heading", { name: /13 Nov 2026/ })).toBeVisible();
  await page.waitForTimeout(1100);
  await expect(page.getByRole("button", { name: "Favorite", exact: true })).toHaveCount(0);
  await expect(simHost).not.toHaveAttribute("data-sim-note-id", /.+/);
  await expect(editor).not.toContainText("Delayed A text");

  // D. Recoverable fail-once on parameterised unwritten trade (18 Nov).
  await open(page, "/lab/app-shell/notebook/trade?trade=00000000-0000-4000-9000-000000000011&design=premium&save=fail-once");
  await expect(page.getByRole("button", { name: "Favorite", exact: true })).toHaveCount(0);
  await editor.click();
  await page.keyboard.type("Fail once param trade");
  await expect(page.getByRole("status").filter({ hasText: /didn't save/ })).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("button", { name: "Favorite", exact: true })).toHaveCount(0);
  await page.keyboard.type(" retried");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("button", { name: "Favorite", exact: true })).toBeVisible();
  await expect(simHost).toHaveAttribute("data-sim-save-count", "1");
  await expect(simHost).toHaveAttribute("data-sim-rev", "1");
});

test.describe("F3: toolbar and save-error / conflict layout never overlap or overflow across viewports", () => {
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
      test(`${saveMode} at ${vp.width}px`, async ({ page }) => {
        await page.setViewportSize(vp);
        await open(page, `/lab/app-shell/notebook/trade?design=premium&save=${saveMode}`);
        const editor = page.getByRole("textbox", { name: "Trade note" });
        await editor.click();
        await page.keyboard.type(" x");

        const errorRow = page.locator('[data-slot="premium-editor-error-row"]');
        await expect(errorRow).toBeVisible({ timeout: 3000 });
        if (saveMode === "conflict") {
          // S3 Live: a conflict keeps the text and asks; nothing reloads it away (no plain Reload).
          const choose = page.getByRole("region", { name: "Choose a version" });
          await expect(choose.getByRole("button", { name: "Use the saved version" })).toBeVisible();
          await expect(choose.getByRole("button", { name: "Copy my text" })).toBeVisible();
          await expect(page.getByRole("button", { name: "Reload" })).toHaveCount(0);
        }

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
      });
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

    await page.locator("#note-title").click();
    await expect(toolbarWrap).toHaveAttribute("data-editing", "false");
    const blurY = (await editor.boundingBox())!.y;
    expect(Math.abs(blurY - idleY), `Mobile blur jump in ${theme}`).toBeLessThanOrEqual(2);
  }
});

test("F6 & R3: strict sticky-clearance, in-place breakpoint transitions, caret clearance & responsive reflow", async ({ page }) => {
  // 1. In-place breakpoint transitions without reload: 767 -> 768 -> 767 -> 959 -> 960 -> 1024 -> 1440.
  await page.setViewportSize({ width: 767, height: 800 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=long");
  const editor = page.getByRole("textbox", { name: "Trade note" });
  const beforeHandle = await editor.elementHandle();
  await editor.click();
  await page.keyboard.type(" StickyCheck");
  await page.evaluate(() => window.scrollTo(0, 650));
  await assertStickyClearance(page, true, "in-place 767px");

  for (const step of [
    { width: 768, height: 800, mobile: false, label: "in-place 768px" },
    { width: 767, height: 800, mobile: true, label: "in-place back to 767px" },
    { width: 959, height: 800, mobile: false, label: "in-place 959px" },
    { width: 960, height: 800, mobile: false, label: "in-place 960px" },
    { width: 1024, height: 768, mobile: false, label: "in-place 1024px" },
    { width: 1440, height: 900, mobile: false, label: "in-place 1440px" },
  ]) {
    await page.setViewportSize({ width: step.width, height: step.height });
    await page.evaluate(() => window.scrollTo(0, 650));
    await assertStickyClearance(page, step.mobile, step.label);
  }
  const afterHandle = await editor.elementHandle();
  expect(await page.evaluate(([a, b]) => a === b, [beforeHandle, afterHandle] as const)).toBe(true);
  await expect(editor).toContainText("StickyCheck");

  // 2. Phone (375px) + responsive reflow approximation (720x450, approximating 200% zoom at 1440x900).
  for (const vp of [
    { width: 375, height: 812, mobile: true, label: "phone 375px" },
    { width: 720, height: 450, mobile: true, label: "reflow approximation 720x450" },
  ]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await open(page, "/lab/app-shell/notebook/trade?design=premium&state=long");
    await editor.click();
    await page.evaluate(() => window.scrollTo(0, 550));
    await assertStickyClearance(page, vp.mobile, vp.label);
  }

  // 3. Caret clearance in long document with wrapped save=error feedback.
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=long&save=error");
  await editor.click();
  await page.keyboard.type(" CaretCheck");
  await expect(page.locator('[data-slot="premium-editor-error-row"]')).toBeVisible({ timeout: 3000 });
  await page.keyboard.press("ArrowDown");
  const caretCheck = await page.evaluate(() => {
    const tb = document.querySelector<HTMLElement>('[data-slot="premium-editor-toolbar"]');
    const sel = window.getSelection();
    if (!tb || !sel || sel.rangeCount === 0) return null;
    const rangeRect = sel.getRangeAt(0).getBoundingClientRect();
    const tbRect = tb.getBoundingClientRect();
    return { caretTop: rangeRect.top, tbBottom: tbRect.bottom };
  });
  expect(caretCheck).not.toBeNull();
  expect(caretCheck!.caretTop).toBeGreaterThanOrEqual(caretCheck!.tbBottom - 2);
});

test("F7: dedicated trade-empty slow first save, immediate Favorite, fail-once, conflict & editor identity", async ({ page }) => {
  await open(page, "/lab/app-shell/notebook/trade-empty?design=premium&save=slow");
  const editor = page.getByRole("textbox", { name: "Trade note" });
  const beforeHandle = await editor.elementHandle();
  await editor.click();
  await page.keyboard.type("First part");
  await expect(page.getByRole("status").filter({ hasText: "Saving…" })).toBeVisible({ timeout: 2500 });
  await page.keyboard.type(" second part");
  const simHost = page.locator("[data-sim-note-id]");
  await expect(simHost).toHaveAttribute("data-sim-save-count", "2", { timeout: 5000 });
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 4000 });
  await expect(editor).toContainText("First part second part");

  const noteId = await simHost.getAttribute("data-sim-note-id");
  expect(noteId).toBeTruthy();
  expect(Number(await simHost.getAttribute("data-sim-rev"))).toBeGreaterThanOrEqual(2);
  const afterHandle = await editor.elementHandle();
  expect(await page.evaluate(([a, b]) => a === b, [beforeHandle, afterHandle] as const)).toBe(true);

  const favBtn = page.getByRole("button", { name: "Favorite", exact: true });
  await expect(favBtn).toBeVisible();
  await favBtn.click();
  await expect(simHost).toHaveAttribute("data-sim-last-fav-id", noteId!);
  expect(Number(await simHost.getAttribute("data-sim-last-fav-rev"))).toBeGreaterThanOrEqual(1);

  await open(page, "/lab/app-shell/notebook/trade-empty?design=premium&save=fail-once");
  await expect(page.getByRole("button", { name: "Favorite", exact: true })).toHaveCount(0);
  await editor.click();
  await page.keyboard.type("Transient failure draft");
  await expect(page.getByRole("status").filter({ hasText: /didn't save/ })).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("button", { name: "Favorite", exact: true })).toHaveCount(0);
  await page.keyboard.type(" recovered");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole("button", { name: "Favorite", exact: true })).toBeVisible();
  await expect(simHost).toHaveAttribute("data-sim-save-count", "1");
  await expect(simHost).toHaveAttribute("data-sim-rev", "1");

  await open(page, "/lab/app-shell/notebook/trade?design=premium&save=conflict");
  await editor.click();
  await page.keyboard.type(" Conflict text");
  await expect(page.getByRole("status").filter({ hasText: /changed elsewhere/ })).toBeVisible({ timeout: 3000 });
  await page.keyboard.type(" still here");
  await expect(page.getByRole("status").filter({ hasText: /changed elsewhere/ })).toBeVisible();
  await expect(editor).toContainText("Conflict text still here");
});

test("R4: restored regression coverage for Link dialog Escape, archived, discretionary, A+ laurel & expanded Trade Summary", async ({ page }) => {
  // A. Link dialog & focus restoration + E. Expanded Trade Summary & draft preservation
  await open(page, "/lab/app-shell/notebook/trade?design=premium");
  const summary = page.locator('[data-slot="premium-trade-summary"]');
  const editor = page.getByRole("textbox", { name: "Trade note" });
  const tb = page.locator('[data-slot="premium-editor-toolbar"]');

  const idBefore = await editor.elementHandle();
  await editor.click();
  await page.keyboard.type(" LinkDraft");
  const directLink = tb.getByRole("button", { name: "Link", exact: true });
  if (await directLink.isVisible()) {
    await directLink.click();
  } else {
    await tb.getByRole("button", { name: "More formatting options" }).click();
    await page.getByRole("menuitem", { name: "Link", exact: true }).click();
  }
  const linkInput = page.getByLabel("Link address");
  await expect(linkInput).toBeVisible();
  await linkInput.press("Escape");
  await expect(linkInput).toHaveCount(0);
  await expect(editor).toBeFocused();
  await expect(editor).toContainText("LinkDraft");

  // E. Expanded Trade Summary: independent Details & View trade details, aria-expanded, units, RuleSections, Privacy
  const detailsBtn = summary.getByRole("button", { name: "Details" });
  await expect(detailsBtn).toHaveAttribute("aria-expanded", "false");
  await detailsBtn.click();
  const hideBtn = summary.getByRole("button", { name: "Hide details" });
  await expect(hideBtn).toHaveAttribute("aria-expanded", "true");
  await expect(summary).toContainText("Lots");
  await expect(summary).toContainText("Gross pips");
  await expect(summary).toContainText("Liquidity & DXY");
  await expect(summary.getByRole("link", { name: "Grade again" })).toHaveAttribute("href", /\/lab\/grade\?design=premium/);
  await expect(summary.getByRole("link", { name: "View model" })).toHaveAttribute("href", /\/lab\/models\/slq\?design=premium/);
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(summary).toContainText("−1.05R");
  await expect(summary).not.toContainText("$");
  await expect(summary.locator('[aria-label="Monetary result hidden"]')).toHaveCount(1);
  await expect(summary.locator('[aria-label="Lots hidden"]')).toHaveCount(1);
  await hideBtn.click();
  await expect(summary.getByRole("button", { name: "Details" })).toHaveAttribute("aria-expanded", "false");
  await expect(editor).toContainText("LinkDraft");
  const idAfter = await editor.elementHandle();
  expect(await page.evaluate(([a, b]) => a === b, [idBefore, idAfter] as const)).toBe(true);

  // B. Archived account restrictions (collapsed & expanded)
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=archived&summary=open");
  await expect(summary).toContainText("4/5");
  await expect(summary).toContainText("Account archived");
  await expect(summary.getByRole("link", { name: /^Grade/ })).toHaveCount(0);

  // C. Discretionary grade presentation (no Rule break or letter grade)
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=discretionary");
  await expect(summary).toContainText("Discretionary");
  await expect(summary).not.toContainText("Rule break");

  // D. A+ grade presentation (5/5, A+ laurel present, moonlight stars present, no Rule break)
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=aplus");
  await expect(summary).toContainText("5/5");
  await expect(summary.locator('[data-mark="A+"]')).toBeVisible();
  await expect(summary.locator('[aria-label*="execution rating"]')).toBeVisible();
  await expect(summary).not.toContainText("Rule break");

  // F1 & F3: Grade unavailable, Missed trade, Missing R
  await open(page, "/lab/app-shell/notebook/trade?design=premium&state=unavailable");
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
