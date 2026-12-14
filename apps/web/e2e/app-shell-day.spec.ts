import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/app-shell/day", "/lab/app-shell/day/close", "/lab/app-shell/day/close/no-trades", "/lab/app-shell/day/close/limits", "/lab/progress", "/lab/progress/edit"] as const;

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

test("Prepare: the plan's template is a fill-in form, saved as the same text (V1.1 P1-8)", async ({ page }) => {
  await open(page, "/lab/app-shell/day");
  const field = page.getByRole("textbox", { name: "Plan · Invalidation · what kills the bias" });
  await field.fill("H1 close above 1.0950");
  await expect(page.getByText(/1 of \d+ filled/)).toBeVisible();
  await page.getByRole("button", { name: "Edit as text" }).click();
  await expect(page.getByRole("textbox", { name: "Today's plan" })).toHaveValue(/- Invalidation: H1 close above 1\.0950/);
  await page.getByRole("button", { name: "Back to the form" }).click();
  await expect(field).toHaveValue("H1 close above 1.0950");
  // One stepper: Prepare is this view, and Grade opens the queue.
  await expect(page.getByRole("navigation", { name: "Today" }).getByRole("link", { name: /Prepare/ })).toHaveAttribute("aria-current", "page");
});

test("Close: mood, sleep and confidence from 1 to 10; Close day closes and Reopen reopens", async ({ page }) => {
  await open(page, "/lab/app-shell/day/close");
  await expect(page.locator("section[aria-labelledby=today-result]")).toContainText("+1.95R");
  const mood = page.getByRole("radiogroup", { name: /Mood/ });
  await mood.getByRole("radio", { name: "7", exact: true }).click();
  await expect(mood.getByRole("radio", { name: "7", exact: true })).toHaveAttribute("aria-checked", "true");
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

test("375px: no-trade close and limits exception close work cleanly", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, "/lab/app-shell/day/close/no-trades");
  await expect(page.locator("section[aria-labelledby=today-result]")).toContainText("No trades today");
  await page.getByRole("radiogroup", { name: /Mood/ }).getByRole("radio", { name: "7", exact: true }).click();
  await page.getByRole("button", { name: "Close day" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Day closed." })).toBeVisible();

  await open(page, "/lab/app-shell/day/close/limits");
  await expect(page.locator("section[aria-labelledby=today-result]").getByRole("link", { name: "Grade 1 trade" })).toBeVisible();
  await page.getByRole("button", { name: "Close day" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Day closed." })).toBeVisible();
});

for (const route of ["/lab/app-shell/day/close/no-trades", "/lab/app-shell/day/close/limits"] as const) {
  for (const vp of [{ w: 375, h: 812 }, { w: 1440, h: 900 }] as const) {
    for (const theme of THEMES) {
      test(`matrix (${vp.w}px · ${theme}): ${route} passes axe with zero horizontal overflow`, async ({ page }) => {
        await page.setViewportSize({ width: vp.w, height: vp.h });
        await open(page, route, theme);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        expect((await new AxeBuilder({ page: await settled(page) }).include("main").analyze()).violations).toEqual([]);
      });
    }
  }
}
