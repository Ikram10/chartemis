import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/review", "/lab/review/2026-11-02", "/lab/review/2026-10-26"] as const;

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
      expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });
  }
}

test("a week not reviewed yet: the costliest rule is picked, and Save turns the form into text with Edit", async ({ page }) => {
  await open(page, "/lab/review/2026-11-02");
  const mine = page.locator("section[aria-labelledby=review-yours]");
  await expect(mine.getByLabel("One rule to watch next week")).toHaveValue("slq.s4.limit-order");
  await expect(mine).toContainText("Cost you −1.99R this week (missed 1 of 2).");
  await mine.getByLabel("Keep").fill("Closing every day in the journal");
  // Enter moves to the next line; leaving with an unsaved review asks first.
  await mine.getByLabel("Keep").press("Enter");
  await expect(mine.getByLabel("Stop")).toBeFocused();
  page.once("dialog", (d) => void d.dismiss());
  await page.getByRole("link", { name: "Previous week" }).click();
  await expect(page).toHaveURL(/\/lab\/review\/2026-11-02$/);
  await mine.getByRole("button", { name: "Save review" }).click();
  await expect(mine.getByRole("status")).toHaveText("Review saved.");
  await expect(mine).toContainText("Closing every day in the journal");
  await expect(mine.getByRole("button", { name: "Edit" })).toBeFocused();
  await mine.getByRole("button", { name: "Edit" }).click();
  await expect(mine.getByLabel("Keep")).toBeFocused();
});

test("a saved week reads as text; the recap and the Today card link to it", async ({ page }) => {
  await open(page, "/lab/review");
  const mine = page.locator("section[aria-labelledby=review-yours]");
  await expect(mine).toContainText("Saved Sat 14 Nov, 10:20");
  await expect(mine).toContainText("No breakeven before target.");
  await expect(page.getByRole("link", { name: "Next week" })).toHaveCount(0);
  await page.getByRole("link", { name: "Previous week" }).click();
  await expect(page).toHaveURL(/\/lab\/review\/2026-11-02$/);

  await open(page, "/lab/reports/recaps/weekly-2026-11-09");
  await page.getByRole("link", { name: "Review this week" }).click();
  await expect(page).toHaveURL(/\/lab\/review\/2026-11-09$/);

  await open(page, "/lab/app-shell/day");
  const card = page.locator("section[aria-labelledby=today]");
  await expect(card).toContainText("Rule to watch");
  await expect(card).toContainText("SLQ · Kept 1 of 1 this week");
});

test("a quiet week has no suggestion and no trades figures", async ({ page }) => {
  await open(page, "/lab/review/2026-10-26");
  await expect(page.locator("section[aria-labelledby=review-week]")).toContainText("No trades this week.");
  await expect(page.locator("section[aria-labelledby=review-yours]")).toContainText("No graded trades this week, so nothing is suggested.");
  await expect(page.getByLabel("One rule to watch next week")).toHaveValue("");
});
