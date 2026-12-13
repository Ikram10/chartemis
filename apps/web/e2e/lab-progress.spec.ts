import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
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
      const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
      expect(summary).toEqual([]);
    });
  }
}

test("today shows 4 of 4 decided with two open (journal late, Q72; Day closed open until the day ends)", async ({ page }) => {
  await open(page, "/lab/progress");
  const todayCard = page.locator("section[aria-labelledby=progress-streak]");
  await expect(todayCard).toContainText("4/4");
  await expect(todayCard).toContainText("4 met of 4 decided");
  await expect(todayCard).toContainText("2 open");
  const checklist = page.locator("section[aria-labelledby=progress-checklist]");
  await expect(checklist).toContainText("Day closed");
  await expect(todayCard).toContainText("Daily checks met");
  const plan = checklist.getByRole("listitem").filter({ hasText: "Journal by 07:00" });
  await expect(plan).toContainText("07:12");
  await expect(plan).toContainText("Late · counted");
  await expect(plan).not.toContainText("Met");
  await expect(page.getByRole("row").filter({ hasText: "Journal by 07:00" })).toContainText("Late · counted");
});

test("the rules table lists the six seeds; Edit rules opens the editor by keyboard", async ({ page }) => {
  await open(page, "/lab/progress");
  const table = page.getByRole("table", { name: "Current rules with follow rate" });
  await expect(table.getByRole("row")).toHaveCount(7);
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

test("heat map: one Tab stop, arrows move by day and week, the focused day shows its tooltip", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/lab/progress");
  const map = page.getByRole("list", { name: "Activity per day" });
  await expect(map.locator('button[tabindex="0"]')).toHaveCount(1);
  const start = map.locator('button[tabindex="0"]');
  const startLabel = await start.getAttribute("aria-label");
  await start.focus();
  await page.keyboard.press("ArrowLeft");
  const moved = map.locator("button:focus");
  const label = await moved.getAttribute("aria-label");
  expect(label).toBeTruthy();
  expect(label).not.toBe(startLabel);
  await expect(moved).toHaveCSS("outline-style", "solid");
  await expect(map.locator('button[tabindex="0"]')).toHaveAttribute("aria-label", label!);
  await expect(page.getByText(label!, { exact: true })).toBeVisible();
  await page.keyboard.press("End");
  await expect(map.locator("button:focus")).toHaveAttribute("aria-label", startLabel!);
});
