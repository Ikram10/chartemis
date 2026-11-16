import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { LAB_ROUTES } from "../src/lab/routes";

/**
 * Captures every lab route in Midnight and Marble at 1440×900, full page, with reduced motion,
 * into design/screens/<route>__<theme>.png. Each top-level section of a page is also saved on
 * its own (<route>__<theme>__<section>.png), which is what the ui-reviewer reads.
 */
const OUT = path.resolve(__dirname, "../../../design/screens");
const THEMES = ["midnight", "marble"] as const;
const slug = (route: string) => route.replace(/^\/lab\/?/, "").replace(/\//g, "-") || "index";

mkdirSync(OUT, { recursive: true });

for (const route of LAB_ROUTES) {
  for (const theme of THEMES) {
    test(`${route.path} in ${theme}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      page.on("pageerror", (error) => errors.push(error.message));

      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
      await page.goto(route.path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await page.evaluate(() => document.fonts.ready);
      // Charts size themselves after layout; wait until every chart has drawn.
      await expect
        .poll(() => page.locator(".recharts-responsive-container:not(:has(svg))").count(), { timeout: 10_000 })
        .toBe(0);

      const name = `${slug(route.path)}__${theme}`;
      await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });

      const sections = page.locator("main > section[aria-labelledby]");
      for (let i = 0; i < (await sections.count()); i++) {
        const section = sections.nth(i);
        const id = await section.getAttribute("aria-labelledby");
        await section.screenshot({ path: path.join(OUT, `${name}__${id}.png`) });
      }

      expect(errors).toEqual([]);
    });
  }
}
