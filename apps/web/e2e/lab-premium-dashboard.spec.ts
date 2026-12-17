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
