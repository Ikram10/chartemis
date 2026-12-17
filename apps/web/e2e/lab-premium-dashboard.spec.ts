import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

for (const theme of ["midnight", "marble"]) {
  for (const variant of ["a", "b", "c"]) {
    test(`premium dashboard ${variant} in ${theme}`, async ({ page }) => {
      await page.addInitScript(t => localStorage.setItem("theme", t), theme);
      const path = "/lab/premium/dashboard?variant=" + variant;
      await page.goto(path);
      const cards = page.getByRole("main").locator('[aria-labelledby=kpis]');
      await expect(cards.locator("h3")).toHaveText(["Net R", "Trade win %", "Profit factor", "Expectancy", "Avg win / avg loss"]);
      await expect(page.getByRole("heading", { name: "Progress tracker" })).toBeVisible();
      await expect(page.locator("#cumulative")).toHaveText("Cumulative net R");
      await expect(page.locator(".recharts-area-curve").first()).toBeVisible();
      if (variant !== "a") await expect(page.locator("[data-premium]")).toHaveAttribute("data-premium", variant);
      const cell = await page.locator("[aria-labelledby=progress] button").first().boundingBox();
      expect(cell?.height).toBe(cell?.width);
      if (variant === "c") {
        await expect(page.locator("h1")).toHaveCSS("font-size", "26px");
        const beam = cards.getByRole("img", { name: /Gross profit .*gross loss/ });
        await expect(beam.locator("rect")).toHaveCount(2);
        await expect(beam.locator("rect").first()).toBeVisible();
        await expect(beam.locator("rect").last()).toBeVisible();
      }
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const clipped = await cards.locator("h3, p").evaluateAll(nodes => nodes.filter(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const card = el.closest("section")!.getBoundingClientRect();
        const text = range.getBoundingClientRect();
        return text.width && (text.right > card.right || text.left < card.left || text.bottom > card.bottom);
      }).map(el => el.textContent));
      expect(clipped).toEqual([]);
      const primary = () => page.getByRole("main").evaluate(el => getComputedStyle(el).getPropertyValue("--ct-primary"));
      const before = await primary();
      await page.goto(path + "&marble=brass");
      await expect(page.locator(".recharts-area-curve").first()).toBeVisible();
      expect((await primary()) !== before).toBe(theme === "marble" && variant === "c");
    });
  }
}

for (const [width, height] of [[375, 812], [1920, 1080], [2560, 1440]] as const) {
  test.describe(`selected C at ${width}`, () => {
    test.use({ viewport: { width, height }, hasTouch: width === 375 });
    for (const theme of ["midnight", "marble"]) {
      test(theme, async ({ page }) => {
        await page.addInitScript(t => localStorage.setItem("theme", t), theme);
        await page.goto("/lab/premium/dashboard?variant=c");
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.locator(".recharts-area-curve").first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const cards = page.locator("[aria-labelledby=kpis] section");
        await expect(cards).toHaveCount(5);
        await expect(cards.getByRole("img", { name: /Gross profit/ })).toBeVisible();
        await expect(page.locator("#progress")).toBeVisible();
        const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
        expect(await fits()).toBe(true);
        const overflow = await page.locator(".premium-stack .card-surface").evaluateAll(nodes =>
          nodes.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.getAttribute("aria-labelledby")));
        expect(overflow).toEqual([]);
        const box = async (id: string) => page.locator(id).evaluate(el => el.getBoundingClientRect().toJSON());
        const today = await box(".premium-today");
        expect(today.height).toBeLessThanOrEqual(width === 375 ? 190 : 80);
        expect(today.width).toBeLessThanOrEqual(2000);
        if (width === 375) {
          expect(today.width).toBe(343);
          expect((await box("[aria-labelledby=kpis] section:last-child")).width).toBe(343);
        } else {
          expect((await box("#calendar")).top).toBeCloseTo((await box("#cumulative")).top, 0);
          expect((await box("[aria-labelledby=recent]")).right).toBeCloseTo(today.right, 0);
        }
        if (process.env.CAPTURE_PREMIUM === "1") {
          await page.screenshot({ path: `../../design/screens/premium-dashboard-variant-c-${width}__${theme}.png`, fullPage: true });
        }
        if (width === 375) {
          const open = page.getByRole("button", { name: "Open the menu" });
          await open.tap();
          const menu = page.getByRole("dialog", { name: "Menu" });
          await expect(menu.getByRole("link", { name: "Add trade" })).toBeFocused();
          await page.keyboard.press("Escape");
          await expect(open).toBeFocused();
          const view = page.getByRole("button", { name: /^View · Nov/ });
          await view.tap();
          await expect(view).toHaveAttribute("aria-expanded", "true");
          expect(await fits()).toBe(true);
          await view.tap();
        }
        await page.getByRole("tab", { name: "Health", exact: true }).click();
        expect(await fits()).toBe(true);
      });
    }
  });
}

test.describe("phone touch targets", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });
  for (const variant of ["b", "c"]) {
    for (const theme of ["midnight", "marble"]) {
      test(`${variant} in ${theme}`, async ({ page }) => {
        await page.addInitScript(t => localStorage.setItem("theme", t), theme);
        await page.goto("/lab/premium/dashboard?variant=" + variant);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.locator(".recharts-area-curve").first()).toBeVisible();

        const checkTargets = async (selector: string) => {
          const targets = page.locator(selector).filter({ visible: true });
          await expect(targets.first()).toBeVisible();
          const undersized = await targets.evaluateAll(elements => elements
            .filter(el => {
              const { width, height } = el.getBoundingClientRect();
              return width < 40 || height < 40;
            })
            .map(el => el.getAttribute("aria-label") || el.textContent));
          expect(undersized, selector).toEqual([]);
        };

        if (variant === "b") await checkTargets("main a.bg-primary");
        await page.getByRole("button", { name: "Open the menu" }).tap();
        const menu = page.getByRole("dialog", { name: "Menu" });
        await expect(menu.getByRole("link", { name: "Add trade" })).toBeFocused();
        await checkTargets('[role="dialog"] nav a');
        await page.keyboard.press("Escape");

        const view = page.getByRole("button", { name: /^View · Nov/ });
        await view.tap();
        await expect(view).toHaveAttribute("aria-expanded", "true");
        await checkTargets(".header-toolbar button");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      });
    }
  }
});
