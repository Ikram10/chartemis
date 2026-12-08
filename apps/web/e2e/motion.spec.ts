import { expect, test, type Page } from "@playwright/test";

/**
 * Design refresh Phase 4 (Ikram, 8 Dec 2026): one motion moment per screen, none under reduced
 * motion, and no figure counts up (V1.1 P0-4). Records every CSS animation that starts.
 */
async function recordAnimations(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __anims: string[] }).__anims = [];
    document.addEventListener("animationstart", (e) => (window as unknown as { __anims: string[] }).__anims.push(e.animationName), true);
  });
}
const started = (page: Page) => page.evaluate(() => (window as unknown as { __anims: string[] }).__anims);

test("the Dashboard's one moment: the hunt line draws in and its arrowhead settles", async ({ page }) => {
  await recordAnimations(page);
  await page.goto("/lab/dashboard");
  await expect(page.locator(".hunt-line").first()).toBeVisible();
  await expect.poll(() => started(page)).toEqual(expect.arrayContaining(["hunt-draw", "hunt-arrow-settle"]));
  expect((await started(page)).filter((n) => n.startsWith("hunt-")).length).toBeLessThanOrEqual(2);
});

test("under reduced motion the Dashboard is still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await recordAnimations(page);
  await page.goto("/lab/dashboard");
  await expect(page.locator(".hunt-line").first()).toBeVisible();
  await page.waitForTimeout(800);
  expect(await started(page)).toEqual([]);
});

async function gradeClean(page: Page) {
  await page.getByRole("button", { name: /Mark all/ }).first().click();
  await page.getByText("slq london sweep asia", { exact: true }).first().click();
  await page.getByText("pro trend", { exact: true }).first().click();
  await page.getByRole("button", { name: /Save & next/ }).first().click();
}

test("Grade: Save stamps the verdict, the next trade slides in, the row ticks; the last save sweeps the cleared queue", async ({ page }) => {
  await recordAnimations(page);
  await page.goto("/lab/grade");
  await gradeClean(page);
  await expect(page).toHaveURL(/\/lab\/grade\/12-oct$/);
  await expect.poll(() => started(page)).toEqual(expect.arrayContaining(["verdict-stamp", "tick-in", "grade-arrive"]));
  // A first visit never moves: only a save does.
  expect(await started(page)).not.toContain("moment-sweep");
  await page.fill("#grade-stop", "1.1180");
  await page.keyboard.press("Enter");
  await gradeClean(page);
  await expect(page).toHaveURL(/\/lab\/grade\/done$/);
  await expect.poll(() => started(page)).toContain("moment-sweep");
});

test("Grade under reduced motion: the save moves on with no motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await recordAnimations(page);
  await page.goto("/lab/grade");
  await gradeClean(page);
  await expect(page).toHaveURL(/\/lab\/grade\/12-oct$/);
  expect(await started(page)).toEqual([]);
});
