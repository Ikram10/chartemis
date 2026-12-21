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

      if (route.width) await page.setViewportSize({ width: route.width, height: route.width < 768 ? 812 : 1440 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
      await page.goto(route.path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      // The streamed shell can resolve before Performance or its charts have mounted.
      if (route.path.startsWith("/lab/app-shell/reports/performance?design=premium")) {
        await expect(page.locator("[data-perf-preview=s5a]")).toBeVisible();
        await expect(page.locator("[data-perf-chart] .recharts-responsive-container svg.recharts-surface")).toHaveCount(2);
      }
      await page.evaluate(() => document.fonts.ready);
      // Charts size themselves after layout; wait until every chart has drawn.
      await expect
        .poll(() => page.locator(".recharts-responsive-container:not(:has(svg))").count(), { timeout: 10_000 })
        .toBe(0);

      const name = `${slug(route.path)}__${theme}`;
      // With a drawer open, the window is what shows (the page below it isn't covered in a full-page shot).
      const drawer = (await page.locator('[role="dialog"]').count()) > 0;
      await save(`${name}.png`, await page.screenshot({ fullPage: !drawer }));

      // A query-string variant is captured whole only; its sections are the same as the base route's.
      if (route.path.includes("?")) return;
      // With a drawer open, the page's sections sit under it: the whole capture is what shows.
      if (drawer) return;
      // A section hidden at this width (a copy shown in the rail instead) has nothing to capture.
      const sections = page.locator("main section[aria-labelledby]").filter({ visible: true });
      for (let i = 0; i < (await sections.count()); i++) {
        const section = sections.nth(i);
        const id = await section.getAttribute("aria-labelledby");
        // An id from React's useId changes with every build, so it can't name a file.
        if (!id || /^_r_/i.test(id)) continue;
        await save(`${name}__${id}.png`, await section.screenshot());
      }

      expect(errors).toEqual([]);
    });
  }
}
