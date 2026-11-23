import { expect, test } from "@playwright/test";

/**
 * One-off capture helper for the 1B-i checkpoint (the real `pnpm screens` script arrives in
 * 1B-ii). Skipped unless CAPTURE_DIR is set:
 *   CAPTURE_DIR=/some/folder pnpm exec playwright test capture-lab
 */
const dir = process.env.CAPTURE_DIR;

for (const theme of ["midnight", "marble"] as const) {
  test(`capture /lab/system in ${theme}`, async ({ page }) => {
    test.skip(!dir, "CAPTURE_DIR not set");
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
    await page.goto("/lab/system");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.locator(".recharts-area-curve")).toBeVisible();
    await page.screenshot({ path: `${dir}/lab-system__${theme}.png`, fullPage: true });
    for (const id of ["slice", "trade-semantics", "data-display", "controls", "states", "primitives"]) {
      await page.locator(`section[aria-labelledby="${id}"]`).screenshot({ path: `${dir}/lab-system__${theme}__${id}.png` });
    }
    expect(errors).toEqual([]);
  });
}
