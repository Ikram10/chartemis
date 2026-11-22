import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/progress", "/lab/progress/edit"] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("h1").filter({ visible: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

for (const theme of THEMES) {
  for (const path of ROUTES) {
    test(`axe: no accessibility violations on ${path} in ${theme}`, async ({ page }) => {
      await open(page, path, theme);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
      expect(summary).toEqual([]);
    });
  }
}

test("today shows 4 of 4 decided with one open (journal late, Q72); Reflect has no rule", async ({ page }) => {
  await open(page, "/lab/progress");
  const todayCard = page.locator("section[aria-labelledby=progress-today]");
  await expect(todayCard).toContainText("4/4");
  await expect(todayCard).toContainText("4 met of 4 decided");
  await expect(todayCard).toContainText("1 open");
  const checklist = page.locator("section[aria-labelledby=progress-checklist]");
  await expect(checklist).toContainText("No Reflect rules.");
  await expect(checklist).toContainText("07:12 · late");
});

test("the rules table lists the five seeds; Edit rules opens the editor by keyboard", async ({ page }) => {
  await open(page, "/lab/progress");
  const table = page.getByRole("table", { name: "Current rules with follow rate" });
  await expect(table.getByRole("row")).toHaveCount(6);
  await page.getByRole("link", { name: "Edit rules" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/lab\/progress\/edit$/);
  await expect(page.getByRole("switch", { name: "Journal by 07:00 on" })).toBeChecked();
});

test("the sidebar links to the Progress Tracker", async ({ page }) => {
  await open(page, "/lab/dashboard");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Progress Tracker" }).click();
  await expect(page).toHaveURL(/\/lab\/progress$/);
});
