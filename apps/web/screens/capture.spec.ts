import { mkdirSync, writeFileSync } from "node:fs";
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
/** "/lab/dashboard?filters=open" → "dashboard-filters-open". */
const slug = (route: string) => route.replace(/^\/lab\/?/, "").replace(/[/?=&]+/g, "-") || "index";

mkdirSync(OUT, { recursive: true });

/**
 * Writes a capture, retrying briefly. On Windows a file that an editor, indexer or virus
 * scanner has open can refuse a write for a moment ("UNKNOWN: unknown error, open").
 */
async function save(name: string, image: Buffer) {
  const file = path.join(OUT, name);
  for (let attempt = 1; ; attempt++) {
    try {
      writeFileSync(file, image);
      return;
    } catch (error) {
      if (attempt === 8) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }
}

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
      await save(`${name}.png`, await page.screenshot({ fullPage: true }));

      // A query-string variant is captured whole only; its sections are the same as the base route's.
      if (route.path.includes("?")) return;
      const sections = page.locator("main section[aria-labelledby]");
      for (let i = 0; i < (await sections.count()); i++) {
        const section = sections.nth(i);
        const id = await section.getAttribute("aria-labelledby");
        await save(`${name}__${id}.png`, await section.screenshot());
      }

      expect(errors).toEqual([]);
    });
  }
}

/**
 * Q-E title-font trial (Phase 3R-0b): four real screens with Inter page titles at 28 and 24, saved
 * as <route>__<font>__<theme>.png beside the Cinzel captures above. Remove with the trial.
 */
const TITLE_TRIAL_ROUTES = ["/lab/dashboard", "/lab/app-shell/models/slq/rules", "/lab/settings/accounts", "/lab/trade/19-nov"];
for (const route of TITLE_TRIAL_ROUTES) {
  for (const font of ["inter", "inter-24"] as const) {
    for (const theme of THEMES) {
      test(`${route} with ${font} titles in ${theme}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.addInitScript(
          ([t, f]) => {
            window.localStorage.setItem("theme", t);
            window.localStorage.setItem("chartemis-lab-title-font", f);
          },
          [theme, font] as const,
        );
        await page.goto(route);
        await expect(page.locator("html")).toHaveAttribute("data-title-font", font);
        await page.evaluate(() => document.fonts.ready);
        await expect
          .poll(() => page.locator(".recharts-responsive-container:not(:has(svg))").count(), { timeout: 10_000 })
          .toBe(0);
        await save(`${slug(route)}__${font}__${theme}.png`, await page.screenshot({ fullPage: true }));
      });
    }
  }
}
