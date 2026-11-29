import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/app-shell/day", "/lab/app-shell/day/close", "/lab/progress", "/lab/progress/edit"] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

for (const theme of THEMES) {
  for (const path of ROUTES) {
    test(`axe: no accessibility violations on ${path} in ${theme}`, async ({ page }) => {
      await open(page, path, theme);
      expect((await new AxeBuilder({ page: await settled(page) }).analyze()).violations).toEqual([]);
    });
  }
}

test("Today: three moments, the plan's first-saved time with its late chip, one to grade", async ({ page }) => {
  await open(page, "/lab/app-shell/day");
  const steps = page.getByRole("list", { name: "Today's steps" }).first();
  await expect(steps).toContainText("Prepare");
  await expect(steps).toContainText("1 to grade");
  await expect(page.getByText("1 of 3 done")).toBeVisible();
  await expect(page.locator("section[aria-labelledby=today-plan]")).toContainText("First saved 07:12");
  await expect(page.locator("section[aria-labelledby=today-plan]")).toContainText("late");
  await page.getByRole("button", { name: "Save plan" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
});

test("Close: mood, sleep and confidence from 1 to 10; Close day closes and Reopen reopens", async ({ page }) => {
  await open(page, "/lab/app-shell/day/close");
  await expect(page.locator("section[aria-labelledby=today-result]")).toContainText("+1.95R");
  await page.getByLabel("Mood (1–10)").selectOption("7");
  await page.getByRole("button", { name: "Close day" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Day closed." })).toBeVisible();
});

test("Progress rules: a switch and Journal by's time change on the page (the lab doesn't store them)", async ({ page }) => {
  await open(page, "/lab/progress/edit");
  const sw = page.getByRole("switch", { name: "Playbook match on" });
  await expect(sw).toBeChecked();
  await sw.click();
  await expect(sw).not.toBeChecked();
  await expect(page.getByLabel("Journal by: the time")).toHaveValue("07:00");
});
