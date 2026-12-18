import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { settled } from "./settled";

const SPECIMEN = "/lab/system/controls";

for (const theme of ["midnight", "marble"] as const) {
  test(`${theme} desktop: switch-off keeps baseline; switch-on applies Variant C §B scale and passes axe`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(SPECIMEN);
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-theme", theme);
    await expect(html).not.toHaveAttribute("data-design");

    // Switch-off baseline (no live/default regression).
    expect(await html.evaluate((el) => getComputedStyle(el).getPropertyValue("--ct-radius-panel").trim())).toBe("16px");
    await expect(page.locator("h1.type-page-title")).toHaveCSS("font-size", "24px");
    await expect(page.getByTestId("btn-primary")).toHaveCSS("height", "28px");
    await expect(page.getByTestId("input-text")).toHaveCSS("height", "32px");
    await expect(page.getByTestId("tabs-line")).toHaveCSS("height", "32px");

    // Enable Premium switch via URL/switch.
    await page.goto(`${SPECIMEN}?design=premium`);
    await expect(html).toHaveAttribute("data-design", "premium");
    await settled(page);

    // 12px panel radius & Variant C §B typography.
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
    await expect(page.getByTestId("tabs-line")).toHaveCSS("height", "44px");
    await expect(page.getByTestId("tabs-segmented")).toHaveCSS("height", "36px");
    await expect(page.getByTestId("toggle-default")).toHaveCSS("height", "36px");
    const textareaHeight = await page.getByTestId("textarea-default").evaluate((el) => el.getBoundingClientRect().height);
    expect(textareaHeight).toBeGreaterThanOrEqual(112);

    // Clean 2px focus outline on content tabs (N13) and zero horizontal overflow.
    const firstTab = page.getByTestId("tabs-line").getByRole("tab").first();
    await firstTab.focus();
    await expect(firstTab).toHaveCSS("outline-width", "2px");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    // Axe accessibility check with Premium active.
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);

    // Live route isolation: ?design=premium must never set data-design on /sign-in.
    await page.goto("/sign-in?design=premium");
    await expect(html).not.toHaveAttribute("data-design");
    expect(await html.evaluate((el) => getComputedStyle(el).getPropertyValue("--ct-radius-panel").trim())).toBe("16px");
  });

  test(`${theme} mobile 375px: 44px touch targets, 16px inputs, and 0px overflow`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${SPECIMEN}?design=premium`);
    await expect(page.locator("html")).toHaveAttribute("data-design", "premium");

    // 44px touch inputs with 16px font size (no iOS zoom) and 10px radius.
    await expect(page.getByTestId("input-text")).toHaveCSS("height", "44px");
    await expect(page.getByTestId("input-text")).toHaveCSS("font-size", "16px");
    await expect(page.getByTestId("input-text")).toHaveCSS("border-top-left-radius", "10px");
    await expect(page.getByTestId("select-default")).toHaveCSS("height", "44px");
    await expect(page.getByTestId("select-default")).toHaveCSS("font-size", "16px");

    // >= 44px buttons & tabs on mobile (>= 40px minimum regression floor).
    for (const id of ["btn-primary", "btn-secondary", "btn-toolbar", "toggle-default", "tabs-line", "tabs-segmented"]) {
      const h = await page.getByTestId(id).evaluate((el) => el.getBoundingClientRect().height);
      expect(h, id).toBeGreaterThanOrEqual(44);
    }

    // Compact switch keeps its visual pill while expanding its hit area via ::after (>= 44px).
    const switchHitHeight = await page.getByTestId("switch-default").evaluate((el) => {
      const box = el.getBoundingClientRect();
      const after = getComputedStyle(el, "::after");
      const top = parseFloat(after.top) || 0;
      const bottom = parseFloat(after.bottom) || 0;
      return box.height - top - bottom;
    });
    expect(switchHitHeight).toBeGreaterThanOrEqual(44);

    // 0px horizontal overflow across key lab routes at 375px with Premium on.
    for (const route of [
      `${SPECIMEN}?design=premium`,
      "/lab/dashboard?design=premium",
      "/lab/app-shell/trades/week?design=premium",
      "/lab/app-shell/notebook/trade?design=premium",
      "/lab/settings/risk?design=premium",
      "/lab/settings/sessions?design=premium",
      "/lab/grade?design=premium",
    ]) {
      await page.goto(route);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, route).toBeLessThanOrEqual(0);
    }
  });
}
