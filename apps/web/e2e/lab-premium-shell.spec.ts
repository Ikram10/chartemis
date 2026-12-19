import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator } from "@playwright/test";
import { settled } from "./settled";

const SCREENS_DIR = path.resolve(__dirname, "../../../design/screens");

/**
 * Effective hit-box rect: union of the element's border box and any absolutely positioned ::after
 * touch target (positioned relative to the element's padding box, inside its borders).
 */
async function hitRect(locator: Locator) {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const after = getComputedStyle(el, "::after");
    if (after.content === "none" || after.position !== "absolute") {
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    }
    const bl = parseFloat(cs.borderLeftWidth) || 0;
    const bt = parseFloat(cs.borderTopWidth) || 0;
    const br = parseFloat(cs.borderRightWidth) || 0;
    const bb = parseFloat(cs.borderBottomWidth) || 0;
    const aLeft = r.left + bl + (parseFloat(after.left) || 0);
    const aTop = r.top + bt + (parseFloat(after.top) || 0);
    const aRight = r.right - br - (parseFloat(after.right) || 0);
    const aBottom = r.bottom - bb - (parseFloat(after.bottom) || 0);
    const left = Math.min(r.left, aLeft);
    const top = Math.min(r.top, aTop);
    const right = Math.max(r.right, aRight);
    const bottom = Math.max(r.bottom, aBottom);
    return { left, right, top, bottom, width: right - left, height: bottom - top };
  });
}

function rectsOverlap(
  a: { left: number; right: number; top: number; bottom: number },
  b: { left: number; right: number; top: number; bottom: number },
) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/** Real browser elementFromPoint() verification across visible edges and expanded ::after hit area. */
async function assertElementHit(locator: Locator, label: string, checkExpanded = true) {
  await locator.scrollIntoViewIfNeeded();
  const failures = await locator.evaluate(
    (el, expanded) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const rad = Math.min(Math.ceil(parseFloat(cs.borderTopLeftRadius) || 0), r.width / 4, r.height / 4);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pts: Array<[string, number, number]> = [
        ["center", (r.left + r.right) / 2, (r.top + r.bottom) / 2],
        ["left+1", r.left + 1, (r.top + r.bottom) / 2],
        ["right-1", r.right - 1, (r.top + r.bottom) / 2],
        ["top+1", (r.left + r.right) / 2, r.top + 1],
        ["bottom-1", (r.left + r.right) / 2, r.bottom - 1],
        ["top-left", r.left + Math.max(1, rad), r.top + Math.max(1, rad)],
        ["bottom-right", r.right - Math.max(1, rad), r.bottom - Math.max(1, rad)],
      ];

      if (expanded) {
        const after = getComputedStyle(el, "::after");
        if (after.content !== "none" && after.position === "absolute") {
          const bl = parseFloat(cs.borderLeftWidth) || 0;
          const bt = parseFloat(cs.borderTopWidth) || 0;
          const br = parseFloat(cs.borderRightWidth) || 0;
          const bb = parseFloat(cs.borderBottomWidth) || 0;
          const left = Math.min(r.left, r.left + bl + (parseFloat(after.left) || 0));
          const top = Math.min(r.top, r.top + bt + (parseFloat(after.top) || 0));
          const right = Math.max(r.right, r.right - br - (parseFloat(after.right) || 0));
          const bottom = Math.max(r.bottom, r.bottom - bb - (parseFloat(after.bottom) || 0));
          const xs = [left + 1, (left + right) / 2, right - 1];
          const ys = [top + 1, (top + bottom) / 2, bottom - 1];
          for (const x of xs) {
            for (const y of ys) {
              pts.push([`hit(${Math.round(x)},${Math.round(y)})`, x, y]);
            }
          }
        }
      }

      const bad: string[] = [];
      for (const [name, x, y] of pts) {
        if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
        const hit = document.elementFromPoint(x, y);
        if (!hit || (hit !== el && !el.contains(hit))) {
          const got = hit ? `${hit.tagName.toLowerCase()}[aria-label="${hit.getAttribute("aria-label") ?? ""}"]` : "null";
          bad.push(`${name}@(${x.toFixed(1)},${y.toFixed(1)}) -> ${got}`);
        }
      }
      return bad;
    },
    checkExpanded,
  );
  expect(failures, `${label} elementFromPoint failures`).toEqual([]);
}

for (const theme of ["midnight", "marble"] as const) {
  test(`${theme} desktop 1440 & 1920: V3A shell dimensions, nav groups, Grade badge, footer and axe`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/lab/dashboard?design=premium");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.locator("html")).toHaveAttribute("data-design", "premium");
    await settled(page);

    const header = page.locator("header").first();
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(header).toHaveCSS("height", "64px");
    await expect(header).toHaveCSS("position", "static");
    await expect(nav).toHaveCSS("width", "248px");
    await expect(nav).toHaveCSS("padding-left", "12px");
    await expect(nav).toHaveCSS("padding-right", "12px");

    // Option B compact 32px Add trade button.
    const addTrade = nav.getByRole("link", { name: "Add trade" });
    await expect(addTrade).toHaveCSS("height", "32px");

    // 44px nav rows, 18px icons, 13px/18px labels (active 500, inactive 400), 3px brass active edge.
    const dashLink = nav.getByRole("link", { name: "Dashboard" });
    const tradesLink = nav.getByRole("link", { name: "Trades" });
    await expect(dashLink).toHaveCSS("height", "44px");
    await expect(dashLink).toHaveCSS("font-size", "13px");
    await expect(dashLink).toHaveCSS("line-height", "18px");
    await expect(dashLink).toHaveCSS("font-weight", "500");
    await expect(tradesLink).toHaveCSS("height", "44px");
    await expect(tradesLink).toHaveCSS("font-size", "13px");
    await expect(tradesLink).toHaveCSS("line-height", "18px");
    await expect(tradesLink).toHaveCSS("font-weight", "400");
    await expect(dashLink.locator("svg").first()).toHaveCSS("width", "18px");
    await expect(dashLink.locator("svg").first()).toHaveCSS("height", "18px");
    const activeShadow = await dashLink.evaluate((el) => getComputedStyle(el).boxShadow);
    expect(activeShadow).toContain("3px 0px 0px 0px");

    // Logical grouping: 3 groups separated by 2 hairline dividers; "Progress" label under Premium.
    await expect(nav.locator("hr")).toHaveCount(2);
    await expect(nav.getByRole("link", { name: "Progress", exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Help" })).toHaveCount(0);

    // Fixture-derived Grade pending badge (single-digit: 2).
    const gradeLink = nav.getByRole("link", { name: "Grade 2 pending" });
    await expect(gradeLink).toBeVisible();
    await expect(gradeLink.locator('[data-slot="grade-pending-badge"]')).toContainText("2");

    // Anchored Settings & Profile footer (44px rows, 13px/18px weight 400); Profile opens shared fixture-safe menu.
    const settingsLink = nav.getByRole("link", { name: "Settings" });
    await expect(settingsLink).toHaveCSS("height", "44px");
    await expect(settingsLink).toHaveCSS("font-size", "13px");
    await expect(settingsLink).toHaveCSS("line-height", "18px");
    await expect(settingsLink).toHaveCSS("font-weight", "400");
    const profileBtn = nav.getByRole("button", { name: "Profile" });
    await expect(profileBtn).toHaveCSS("height", "44px");
    await expect(profileBtn).toHaveCSS("font-size", "13px");
    await expect(profileBtn).toHaveCSS("line-height", "18px");
    await expect(profileBtn).toHaveCSS("font-weight", "400");
    await profileBtn.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Settings" })).toBeVisible();
    await expect(menu.getByRole("menuitemcheckbox", { name: "Colour-blind gains and losses" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(profileBtn).toBeFocused();

    // 0px overflow & 0 axe violations at 1440.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);

    // 1920x1080 check.
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect(nav).toHaveCSS("width", "248px");
    await expect(header).toHaveCSS("height", "64px");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    // SettingsMenu parity at 1440.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/lab/settings/risk?design=premium");
    const settingsNav = page.getByRole("navigation", { name: "Settings" });
    await expect(settingsNav).toHaveCSS("width", "248px");
    await expect(settingsNav.getByRole("link", { name: "Risk" })).toHaveCSS("height", "44px");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test(`${theme} Grade badge states (0, 2, 13) & collapsed 68px rail tooltips`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width: 1440, height: 900 });

    // Single-digit (2) in forced collapsed rail (/lab/collapsed).
    await page.goto("/lab/collapsed?design=premium");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav).toHaveCSS("width", "68px");
    const addTrade = nav.getByRole("link", { name: "Add trade" });
    await expect(addTrade).toHaveCSS("width", "32px");
    await expect(addTrade).toHaveCSS("height", "32px");
    const gradeCollapsed = nav.getByRole("link", { name: "Grade 2 pending" });
    await expect(gradeCollapsed).toHaveCSS("width", "44px");
    await expect(gradeCollapsed).toHaveCSS("height", "44px");
    await expect(gradeCollapsed.locator('[data-slot="grade-pending-badge"]')).toHaveText("2");
    await gradeCollapsed.hover();
    await expect(page.locator('[data-slot="tooltip-content"]')).toHaveText("Grade · 2 pending");

    // Zero pending count on empty dashboard.
    await page.goto("/lab/empty/dashboard?design=premium");
    await expect(nav.locator('[data-slot="grade-pending-badge"]')).toHaveCount(0);
    const gradeZero = nav.getByRole("link", { name: "Grade", exact: true });
    await expect(gradeZero).toBeVisible();
    await page.getByRole("button", { name: "Collapse the sidebar" }).click();
    await gradeZero.hover();
    await expect(page.locator('[data-slot="tooltip-content"]')).toHaveText("Grade");

    // Multi-digit pending count (13, practice queue fixture).
    await page.goto("/lab/dashboard?design=premium&queue=practice");
    const gradeMulti = nav.getByRole("link", { name: "Grade 13 pending" });
    await expect(gradeMulti).toBeVisible();
    await expect(gradeMulti.locator('[data-slot="grade-pending-badge"]')).toContainText("13");
    await gradeMulti.hover();
    await expect(page.locator('[data-slot="tooltip-content"]')).toHaveText("Grade · 13 pending");
  });

  test(`${theme} breakpoint boundaries (767/768, 959/960, 1024x768, 1279/1280) & preference isolation`, async ({ page }) => {
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
      // Pre-seed legacy live/switch-off preference to verify complete isolation.
      localStorage.setItem("chartemis.sidebar.collapsed", "1");
    }, theme);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/lab/dashboard?design=premium");
    const header = page.locator("header").first();
    const nav = page.getByRole("navigation", { name: "Main" });

    // Legacy preference ("1") must NOT collapse Premium.
    await expect(nav).toHaveCSS("width", "248px");

    // Collapse at 1440 -> writes Premium key only, leaves legacy key intact.
    await page.getByRole("button", { name: "Collapse the sidebar" }).click();
    await expect(nav).toHaveCSS("width", "68px");
    expect(await page.evaluate(() => localStorage.getItem("chartemis.premium.sidebar.collapsed"))).toBe("1");
    expect(await page.evaluate(() => localStorage.getItem("chartemis.sidebar.collapsed"))).toBe("1");

    // Expand at 1440 -> persists across reload; legacy key stays "1".
    await page.getByRole("button", { name: "Expand the sidebar" }).click();
    await expect(nav).toHaveCSS("width", "248px");
    await page.reload();
    await expect(nav).toHaveCSS("width", "248px");
    expect(await page.evaluate(() => localStorage.getItem("chartemis.premium.sidebar.collapsed"))).toBe("0");
    expect(await page.evaluate(() => localStorage.getItem("chartemis.sidebar.collapsed"))).toBe("1");

    // 1279px -> auto-collapses to 68px rail without overwriting remembered desktop preference ("0").
    await page.setViewportSize({ width: 1279, height: 900 });
    await expect(nav).toHaveCSS("width", "68px");
    await expect(header).toHaveCSS("height", "64px");
    expect(await page.evaluate(() => localStorage.getItem("chartemis.premium.sidebar.collapsed"))).toBe("0");

    // 1024x768 -> still in rail-default band; expanding in-session never overwrites localStorage.
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(nav).toHaveCSS("width", "68px");
    await page.getByRole("button", { name: "Expand the sidebar" }).click();
    await expect(nav).toHaveCSS("width", "248px");
    expect(await page.evaluate(() => localStorage.getItem("chartemis.premium.sidebar.collapsed"))).toBe("0");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    // 1280px -> returns to remembered desktop preference (expanded 248px).
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(nav).toHaveCSS("width", "248px");

    // 960px -> collapsed 68px rail + 64px header.
    await page.setViewportSize({ width: 960, height: 900 });
    await expect(nav).toHaveCSS("width", "68px");
    await expect(header).toHaveCSS("height", "64px");

    // 959px -> drawer mode + 56px static header; opening drawer then widening to 960px closes drawer.
    await page.setViewportSize({ width: 959, height: 900 });
    await expect(nav).toBeHidden();
    await expect(header).toHaveCSS("height", "56px");
    await expect(header).toHaveCSS("position", "static");
    await page.getByRole("button", { name: "Open the menu" }).click();
    await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
    await page.setViewportSize({ width: 960, height: 900 });
    await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCount(0);
    await expect(nav).toHaveCSS("width", "68px");

    // 768px -> static 56px header, drawer mode.
    await page.setViewportSize({ width: 768, height: 900 });
    await expect(header).toHaveCSS("position", "static");
    await expect(header).toHaveCSS("height", "56px");
    await expect(nav).toBeHidden();

    // 767px -> sticky 56px header, drawer mode.
    await page.setViewportSize({ width: 767, height: 900 });
    await expect(header).toHaveCSS("position", "sticky");
    await expect(header).toHaveCSS("height", "56px");
    await expect(nav).toBeHidden();

    // Switch OFF preserves legacy dimensions and "Progress Tracker" label; /sign-in never leaks.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/lab/dashboard");
    await expect(page.locator("html")).not.toHaveAttribute("data-design");
    await expect(header).toHaveCSS("height", "56px");
    // Legacy key was "1", so legacy sidebar loads collapsed at 60px!
    await expect(nav).toHaveCSS("width", "60px");
    await page.getByRole("button", { name: "Expand the sidebar" }).click();
    await expect(nav).toHaveCSS("width", "240px");
    await expect(nav.getByRole("link", { name: "Progress Tracker" })).toBeVisible();

    await page.goto("/sign-in?design=premium");
    await expect(page.locator("html")).not.toHaveAttribute("data-design");
  });

  test(`${theme} coarse 375x812, 375x667, 820x1180 & 960x900: touch targets, nested Escape, drawer capture & scroll`, async ({ browser }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
    });
    await context.addInitScript((value) => localStorage.setItem("theme", value), theme);
    const page = await context.newPage();

    try {
      await page.goto("/lab/dashboard?design=premium");
      await settled(page);

      const header = page.locator("header").first();
      await expect(header).toHaveCSS("height", "56px");
      await expect(header).toHaveCSS("position", "sticky");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

      // Header touch targets >= 44x44px with zero overlap and elementFromPoint pass.
      const menuBtn = page.getByRole("button", { name: "Open the menu" });
      const accountTrigger = header.locator('[data-slot="account-selector-trigger"]');
      const themeBtn = page.getByRole("button", { name: "Switch theme" });
      const accountBtn = page.getByRole("button", { name: "Account menu" });

      const headerControls = [
        ["Menu", menuBtn],
        ["AccountTrigger", accountTrigger],
        ["Theme", themeBtn],
        ["Account", accountBtn],
      ] as const;
      const rects = [];
      for (const [label, loc] of headerControls) {
        await expect(loc).toBeVisible();
        const r = await hitRect(loc);
        expect(r.width, `375 ${label} width`).toBeGreaterThanOrEqual(44);
        expect(r.height, `375 ${label} height`).toBeGreaterThanOrEqual(44);
        rects.push([label, r] as const);
        await assertElementHit(loc, `375 header ${label}`);
      }
      for (let i = 0; i < rects.length - 1; i++) {
        expect(rectsOverlap(rects[i]![1], rects[i + 1]![1]), `${rects[i]![0]} vs ${rects[i + 1]![0]} overlap`).toBe(false);
      }

      // Open 320px drawer & capture open mobile drawer screenshot (Midnight & Marble).
      await menuBtn.click();
      const drawer = page.getByRole("dialog", { name: "Menu" });
      await expect(drawer).toBeVisible();
      await expect(drawer).toHaveCSS("width", "320px");

      mkdirSync(SCREENS_DIR, { recursive: true });
      writeFileSync(path.join(SCREENS_DIR, `premium-shell-drawer-375__${theme}.png`), await page.screenshot({ fullPage: false }));

      // Add trade stays visually 32px with >= 44x44px hit box; no overlap with Dashboard below.
      const drawerAddTrade = drawer.getByRole("link", { name: "Add trade" });
      const drawerDash = drawer.getByRole("link", { name: "Dashboard" });
      const drawerTrades = drawer.getByRole("link", { name: "Trades" });
      const drawerSettings = drawer.getByRole("link", { name: "Settings" });
      await expect(drawerAddTrade).toHaveCSS("height", "32px");
      await expect(drawerDash).toHaveCSS("font-size", "13px");
      await expect(drawerDash).toHaveCSS("line-height", "18px");
      await expect(drawerDash).toHaveCSS("font-weight", "500");
      await expect(drawerTrades).toHaveCSS("font-size", "13px");
      await expect(drawerTrades).toHaveCSS("line-height", "18px");
      await expect(drawerTrades).toHaveCSS("font-weight", "400");
      await expect(drawerSettings).toHaveCSS("font-size", "13px");
      await expect(drawerSettings).toHaveCSS("line-height", "18px");
      await expect(drawerSettings).toHaveCSS("font-weight", "400");
      const addRect = await hitRect(drawerAddTrade);
      const dashRect = await hitRect(drawerDash);
      expect(addRect.height, "375 drawer Add trade hit height").toBeGreaterThanOrEqual(44);
      expect(addRect.width, "375 drawer Add trade hit width").toBeGreaterThanOrEqual(44);
      expect(rectsOverlap(addRect, dashRect), "375 drawer Add trade vs Dashboard overlap").toBe(false);
      await assertElementHit(drawerAddTrade, "375 drawer Add trade");
      await assertElementHit(drawerDash, "375 drawer Dashboard");
      await assertElementHit(drawer.getByRole("button", { name: "Close the menu" }), "375 drawer Close");

      // Nested Profile dropdown inside drawer: 1st Escape closes menu -> focus Profile; 2nd Escape closes drawer -> focus hamburger.
      const profileBtn = drawer.getByRole("button", { name: "Profile" });
      await expect(profileBtn).toHaveCSS("font-size", "13px");
      await expect(profileBtn).toHaveCSS("line-height", "18px");
      await expect(profileBtn).toHaveCSS("font-weight", "400");
      await profileBtn.scrollIntoViewIfNeeded();
      await profileBtn.click();
      await expect(page.getByRole("menu")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toBeHidden();
      await expect(drawer).toBeVisible();
      await expect(profileBtn).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(menuBtn).toBeFocused();

      // Short phone 375x667: drawer scrolls to reveal Settings & Profile footer; 0px overflow.
      await page.setViewportSize({ width: 375, height: 667 });
      await menuBtn.click();
      await expect(drawer).toBeVisible();
      const shortProfile = drawer.getByRole("button", { name: "Profile" });
      await shortProfile.scrollIntoViewIfNeeded();
      await expect(shortProfile).toBeInViewport();
      await expect(drawer.getByRole("link", { name: "Settings" })).toBeInViewport();
      // Backdrop click at x=355 closes drawer and restores focus.
      await page.mouse.click(355, 300);
      await expect(drawer).toBeHidden();
      await expect(menuBtn).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

      // 820x1180 coarse tablet: drawer mode, static 56px header, no sticky collision, 0px overflow.
      await page.setViewportSize({ width: 820, height: 1180 });
      await expect(header).toHaveCSS("height", "56px");
      await expect(header).toHaveCSS("position", "static");
      await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await assertElementHit(themeBtn, "820 coarse Theme");
      await assertElementHit(accountBtn, "820 coarse Account");

      // 960x900 coarse: 68px collapsed rail + 64px header; 32x32px Add trade has 44x44px hit inside rail, no overlap.
      await page.setViewportSize({ width: 960, height: 900 });
      const nav = page.getByRole("navigation", { name: "Main" });
      await expect(nav).toHaveCSS("width", "68px");
      await expect(header).toHaveCSS("height", "64px");
      const railAdd = nav.getByRole("link", { name: "Add trade" });
      const railDash = nav.getByRole("link", { name: "Dashboard" });
      await expect(railAdd).toHaveCSS("width", "32px");
      await expect(railAdd).toHaveCSS("height", "32px");
      const railAddRect = await hitRect(railAdd);
      const railDashRect = await hitRect(railDash);
      expect(railAddRect.width, "960 coarse rail Add trade hit width").toBeGreaterThanOrEqual(44);
      expect(railAddRect.height, "960 coarse rail Add trade hit height").toBeGreaterThanOrEqual(44);
      expect(railAddRect.left, "960 rail Add trade left within rail").toBeGreaterThanOrEqual(0);
      expect(railAddRect.right, "960 rail Add trade right within 68px rail").toBeLessThanOrEqual(68);
      expect(rectsOverlap(railAddRect, railDashRect), "960 coarse rail Add trade vs Dashboard overlap").toBe(false);
      await assertElementHit(railAdd, "960 coarse rail Add trade");
      await assertElementHit(railDash, "960 coarse rail Dashboard");
      await assertElementHit(nav.getByRole("link", { name: "Settings" }), "960 coarse rail Settings");
      await assertElementHit(nav.getByRole("button", { name: "Profile" }), "960 coarse rail Profile");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    } finally {
      await context.close();
    }
  });
}

test("blocked localStorage and reduced motion work cleanly under Premium", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const blocked = new Proxy(
      {},
      {
        get() {
          return () => {
            throw new DOMException("Storage blocked", "SecurityError");
          };
        },
      },
    );
    Object.defineProperty(window, "localStorage", { value: blocked, configurable: true });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/dashboard?design=premium");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav).toHaveCSS("width", "248px");
  // Reduced motion disables transition duration.
  const duration = await nav.evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
  expect(duration).toBeLessThanOrEqual(0.01);
  // Toggling works via in-memory fallback even when localStorage throws.
  await page.getByRole("button", { name: "Collapse the sidebar" }).click();
  await expect(nav).toHaveCSS("width", "68px");
  await page.getByRole("button", { name: "Expand the sidebar" }).click();
  await expect(nav).toHaveCSS("width", "248px");
});

test("P1 regression: /lab/app-shell/* account menus stay fixture-safe (header & footer)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/app-shell/reports/performance?design=premium");
  await settled(page);

  const postRequests: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST") postRequests.push(req.url());
  });

  // Footer Settings link stays inside /lab.
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/lab/settings/accounts");

  // Footer Profile menu: Settings points to /lab/settings/accounts and Sign out triggers no auth POST or redirect.
  await nav.getByRole("button", { name: "Profile" }).click();
  const footerMenu = page.getByRole("menu", { name: "Profile" });
  await expect(footerMenu.getByRole("menuitem", { name: "Settings" })).toHaveAttribute("href", "/lab/settings/accounts");
  await footerMenu.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(footerMenu).toBeHidden();
  await expect(page).toHaveURL(/\/lab\/app-shell\/reports\/performance\?design=premium$/);

  // Header Account menu: Settings points to /lab/settings/accounts and Sign out triggers no auth POST or redirect.
  await page.getByRole("button", { name: "Account menu" }).click();
  const headerMenu = page.getByRole("menu", { name: "Account menu" });
  await expect(headerMenu.getByRole("menuitem", { name: "Settings" })).toHaveAttribute("href", "/lab/settings/accounts");
  await headerMenu.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(headerMenu).toBeHidden();
  await expect(page).toHaveURL(/\/lab\/app-shell\/reports\/performance\?design=premium$/);
  expect(postRequests).toEqual([]);
});

test("P1 regression: JS-disabled /lab/grade/19-nov renders exactly one <main> and preserves SSR concealment", async ({ browser, baseURL }) => {
  const noJsCtx = await browser.newContext({ javaScriptEnabled: false, baseURL });
  await noJsCtx.addCookies([
    { name: "chartemis_grade_hide_results", value: "1", url: baseURL ?? "http://127.0.0.1:3100" },
  ]);
  const noJsPage = await noJsCtx.newPage();
  try {
    await noJsPage.goto("/lab/grade/19-nov");
    await expect(noJsPage.locator("main")).toHaveCount(1);
    const text = await noJsPage.locator("main").innerText();
    expect(text).toContain("Hidden");
    expect(text).not.toContain("+1.95R");
    expect(text).not.toContain("+$1,950.00");
    expect(text).not.toContain("09:57");
  } finally {
    await noJsCtx.close();
  }
});

for (const mode of [
  { label: "Premium ON", url: "/lab/dashboard?design=premium" },
  { label: "switch OFF", url: "/lab/dashboard" },
] as const) {
  test(`P2 regression (${mode.label}): drawer + Ctrl+K CommandPalette closes topmost overlay first on Escape`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(mode.url);
    await settled(page);

    const openBtn = page.getByRole("button", { name: "Open the menu" });
    await openBtn.click();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Add trade" })).toBeFocused();

    // Open CommandPalette over the open drawer via Ctrl+K.
    await page.keyboard.press("Control+k");
    const paletteInput = page.getByPlaceholder(/Jump to a screen|Search/i);
    await expect(paletteInput).toBeVisible();
    await expect(paletteInput).toBeFocused();

    // First Escape closes only CommandPalette; drawer remains open and focus returns inside the drawer.
    await page.keyboard.press("Escape");
    await expect(paletteInput).toBeHidden();
    await expect(drawer).toBeVisible();
    const focusInsideDrawer = await drawer.evaluate((el) => el.contains(document.activeElement));
    expect(focusInsideDrawer).toBe(true);

    // Tab and Shift+Tab continue to trap cleanly inside the drawer.
    await page.keyboard.press("Tab");
    expect(await drawer.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Shift+Tab");
    expect(await drawer.evaluate((el) => el.contains(document.activeElement))).toBe(true);

    // Second Escape closes the drawer and restores focus to the menu button.
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(openBtn).toBeFocused();
  });
}

test("P2 regression: storage write failure (getItem returns '0', setItem throws) still collapses sidebar in-session", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("chartemis.premium.sidebar.collapsed", "0");
    const proto = Object.getPrototypeOf(window.localStorage);
    const origSetItem = proto.setItem;
    Object.defineProperty(proto, "setItem", {
      configurable: true,
      value(key: string, val: string) {
        if (key === "chartemis.premium.sidebar.collapsed") {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return origSetItem.call(this, key, val);
      },
    });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/lab/dashboard?design=premium");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav).toHaveCSS("width", "248px");

  // Even though getItem still returns "0", toggling collapses via in-memory precedence.
  await page.getByRole("button", { name: "Collapse the sidebar" }).click();
  await expect(nav).toHaveCSS("width", "68px");
  expect(await page.evaluate(() => localStorage.getItem("chartemis.premium.sidebar.collapsed"))).toBe("0");

  await page.getByRole("button", { name: "Expand the sidebar" }).click();
  await expect(nav).toHaveCSS("width", "248px");
});
