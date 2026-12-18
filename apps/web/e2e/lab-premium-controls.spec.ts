import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator } from "@playwright/test";
import { settled } from "./settled";

const SPECIMEN = "/lab/system/controls";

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

for (const theme of ["midnight", "marble"] as const) {
  test(`${theme} desktop: promoted live V2 defaults match Variant C §B scale and pass axe`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(SPECIMEN);
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-theme", theme);
    await expect(html).not.toHaveAttribute("data-design");
    await settled(page);

    // Promoted live defaults: 12px panel radius & Variant C §B typography (no data-design needed).
    expect(await html.evaluate((el) => getComputedStyle(el).getPropertyValue("--ct-radius-panel").trim())).toBe("12px");
    await expect(page.locator(".card-surface").first()).toHaveCSS("border-top-left-radius", "12px");
    await expect(page.locator("h1.type-page-title")).toHaveCSS("font-size", "26px");
    await expect(page.locator("h1.type-page-title")).toHaveCSS("line-height", "34px");
    await expect(page.locator(".type-kpi-hero")).toHaveCSS("line-height", "48px");
    await expect(page.locator(".type-kpi")).toHaveCSS("font-size", "30px");
    await expect(page.locator(".type-card-title").first()).toHaveCSS("font-size", "16px");
    await expect(page.locator(".note-prose")).toHaveCSS("font-size", "16px");
    await expect(page.locator(".note-prose")).toHaveCSS("line-height", "26px");

    // Variant C §B desktop control sizes.
    await expect(page.getByTestId("btn-primary")).toHaveCSS("height", "40px");
    await expect(page.getByTestId("btn-secondary")).toHaveCSS("height", "36px");
    await expect(page.getByTestId("btn-toolbar")).toHaveCSS("height", "34px");
    await expect(page.getByTestId("btn-grade")).toHaveCSS("height", "32px");
    await expect(page.getByTestId("input-text")).toHaveCSS("height", "38px");
    await expect(page.getByTestId("input-numeric")).toHaveCSS("font-variant-numeric", "tabular-nums");
    await expect(page.getByTestId("select-default")).toHaveCSS("height", "38px");
    await expect(page.getByTestId("tabs-segmented")).toHaveCSS("height", "36px");
    await expect(page.getByTestId("toggle-default")).toHaveCSS("height", "36px");
    const textareaHeight = await page.getByTestId("textarea-default").evaluate((el) => el.getBoundingClientRect().height);
    expect(textareaHeight).toBeGreaterThanOrEqual(112);

    // Individual content tab triggers reach >= 44px height & width on desktop.
    const lineTabs = page.getByTestId("tabs-line").getByRole("tab");
    const lineTabCount = await lineTabs.count();
    expect(lineTabCount).toBe(3);
    for (let i = 0; i < lineTabCount; i++) {
      const box = await lineTabs.nth(i).evaluate((el) => el.getBoundingClientRect());
      expect(box.height, `line tab ${i} height`).toBeGreaterThanOrEqual(44);
      expect(box.width, `line tab ${i} width`).toBeGreaterThanOrEqual(44);
    }

    // Clean 2px focus outline on content tabs (N13) and zero horizontal overflow.
    const firstTab = lineTabs.first();
    await firstTab.focus();
    await expect(firstTab).toHaveCSS("outline-width", "2px");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    // Axe accessibility check on live default V2 styles.
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);

    // Lab switch remains functional for V3 and never leaks onto live routes.
    await page.goto(`${SPECIMEN}?design=premium`);
    await expect(html).toHaveAttribute("data-design", "premium");
    await page.goto("/sign-in?design=premium");
    await expect(html).not.toHaveAttribute("data-design");
    expect(await html.evaluate((el) => getComputedStyle(el).getPropertyValue("--ct-radius-panel").trim())).toBe("12px");
  });

  for (const device of [
    { label: "mobile 375px", width: 375, height: 812, hasTouch: true },
    { label: "coarse tablet 820px", width: 820, height: 1180, hasTouch: true },
  ] as const) {
    test(`${theme} ${device.label}: 44x44px touch targets, 16px inputs, no hit-area overlap, and 0px overflow`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width: device.width, height: device.height },
        hasTouch: device.hasTouch,
      });
      await context.addInitScript((value) => localStorage.setItem("theme", value), theme);
      const page = await context.newPage();

      try {
        await page.goto(SPECIMEN);
        await expect(page.locator("html")).not.toHaveAttribute("data-design");

        // 44px touch inputs with 16px font size (no iOS zoom) and 10px radius.
        await expect(page.getByTestId("input-text")).toHaveCSS("height", "44px");
        await expect(page.getByTestId("input-text")).toHaveCSS("font-size", "16px");
        await expect(page.getByTestId("input-text")).toHaveCSS("border-top-left-radius", "10px");
        await expect(page.getByTestId("select-default")).toHaveCSS("height", "44px");
        await expect(page.getByTestId("select-default")).toHaveCSS("font-size", "16px");

        // Buttons (including xs) & toggle reach >= 44x44px.
        for (const id of ["btn-primary", "btn-secondary", "btn-toolbar", "btn-grade", "toggle-default"]) {
          const r = await hitRect(page.getByTestId(id));
          expect(r.height, `${id} height`).toBeGreaterThanOrEqual(44);
          expect(r.width, `${id} width`).toBeGreaterThanOrEqual(44);
        }

        // Individual clickable tab triggers (both line and segmented) reach >= 44x44px.
        for (const listId of ["tabs-line", "tabs-segmented"]) {
          const tabs = page.getByTestId(listId).getByRole("tab");
          const count = await tabs.count();
          for (let i = 0; i < count; i++) {
            const r = await hitRect(tabs.nth(i));
            expect(r.height, `${listId} tab ${i} height`).toBeGreaterThanOrEqual(44);
            expect(r.width, `${listId} tab ${i} width`).toBeGreaterThanOrEqual(44);
          }
        }

        // Compact icon buttons & switches (default and sm) reach >= 44x44px via expanded ::after hit areas.
        const iconSm = await hitRect(page.getByTestId("btn-icon-sm"));
        const iconXs = await hitRect(page.getByTestId("btn-icon-xs"));
        const switchDefault = await hitRect(page.getByTestId("switch-default"));
        const switchSm = await hitRect(page.getByTestId("switch-sm"));
        for (const [name, r] of [
          ["btn-icon-sm", iconSm],
          ["btn-icon-xs", iconXs],
          ["switch-default", switchDefault],
          ["switch-sm", switchSm],
        ] as const) {
          expect(r.height, `${name} hit height`).toBeGreaterThanOrEqual(44);
          expect(r.width, `${name} hit width`).toBeGreaterThanOrEqual(44);
        }

        // Expanded hit areas must not overlap neighbouring controls.
        expect(rectsOverlap(iconSm, iconXs), "icon-sm vs icon-xs overlap").toBe(false);
        expect(rectsOverlap(switchDefault, switchSm), "switch-default vs switch-sm overlap").toBe(false);
        const toggleRect = await hitRect(page.getByTestId("toggle-default"));
        expect(rectsOverlap(toggleRect, switchDefault), "toggle vs switch-default overlap").toBe(false);

        // 0px horizontal overflow across key lab routes (live defaults, no ?design=premium needed).
        for (const route of [
          SPECIMEN,
          "/lab/dashboard",
          "/lab/app-shell/trades/week",
          "/lab/app-shell/notebook/trade",
          "/lab/settings/risk",
          "/lab/settings/sessions",
          "/lab/grade",
        ]) {
          await page.goto(route);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(overflow, `${device.label} ${route}`).toBeLessThanOrEqual(0);
        }

        // Verify real-screen compact touch targets promoted in PR 4 live: Session button & Notebook toolbar.
        await page.goto("/lab/dashboard", { waitUntil: "networkidle" });
        const sessionBtn = page.locator("header button[aria-label^='Session:']").first();
        await expect(sessionBtn).toBeVisible();
        const sessionRect = await hitRect(sessionBtn);
        expect(sessionRect.height, "Session button hit height").toBeGreaterThanOrEqual(44);
        expect(sessionRect.width, "Session button hit width").toBeGreaterThanOrEqual(44);

        await page.goto("/lab/app-shell/notebook/trade", { waitUntil: "networkidle" });
        const boldBtn = page.locator("[role='toolbar'] button[aria-label='Bold']").first();
        await expect(boldBtn).toBeVisible();
        const boldRect = await hitRect(boldBtn);
        expect(boldRect.height, "Notebook Bold button hit height").toBeGreaterThanOrEqual(44);
        expect(boldRect.width, "Notebook Bold button hit width").toBeGreaterThanOrEqual(44);
      } finally {
        await context.close();
      }
    });
  }
}
