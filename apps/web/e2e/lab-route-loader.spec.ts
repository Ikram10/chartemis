import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** D10: the arrow loader for menu navigation, after 300 ms. Fixture pages only. */

const FROM = "/lab/dashboard?design=premium";
const loader = (page: Page) => page.locator("[data-slot=route-loader]");

/** Prefetches never answer, and the page itself answers after `ms`. */
async function slowNavigation(page: Page, ms: number) {
  await page.route(/[?&]_rsc=/, async (route) => {
    const headers = route.request().headers();
    if (headers["next-router-prefetch"] || headers["next-router-segment-prefetch"]) return route.abort();
    await new Promise((r) => setTimeout(r, ms));
    await route.continue().catch(() => {});
  });
}

for (const theme of ["midnight", "marble"]) {
  for (const width of [375, 1440]) {
    test(`a slow page shows the loader in ${theme} at ${width}px, and it leaves with the old page`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((v) => localStorage.setItem("theme", v), theme);
      await slowNavigation(page, 2500);
      await page.goto(FROM);
      if (width === 375) await page.getByRole("button", { name: "Open the menu" }).click();
      await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Models" }).click();
      await expect(loader(page)).toBeVisible();
      await expect(loader(page).getByRole("status")).toContainText("Loading");
      // Reduced motion: the arrow rests.
      expect(await loader(page).locator(".arrow-flight").evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
      expect((await new AxeBuilder({ page }).include("[data-slot=route-loader]").analyze()).violations.map((v) => v.id)).toEqual([]);
      await expect(page).not.toHaveURL(/dashboard/);
      await expect(loader(page)).toHaveCount(0);
    });
  }
}

test("a quick page never shows it", async ({ page }) => {
  await slowNavigation(page, 60);
  await page.goto(FROM);
  await page.evaluate(() => {
    const w = window as unknown as { sawLoader: boolean };
    w.sawLoader = false;
    new MutationObserver(() => {
      if (document.querySelector("[data-slot=route-loader]")) w.sawLoader = true;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Models" }).click();
  await expect(page).not.toHaveURL(/dashboard/);
  expect(await page.evaluate(() => (window as unknown as { sawLoader?: boolean }).sawLoader)).toBe(false);
});
