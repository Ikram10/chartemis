import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/review", "/lab/review/2026-11-09/new", "/lab/review/2026-11-02", "/lab/review/2026-10-26"] as const;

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

test("the week's mistake shows actual net alongside its difference from this week's clean trades", async ({ page }) => {
  await open(page, "/lab/review/2026-11-02");
  const mistakes = page.getByRole("region", { name: "Rule breaks and mistakes" });
  await expect(mistakes).toContainText("Market chased");
  await expect(mistakes).toContainText("1 trade with R");
  await expect(mistakes).toContainText("Actual net −1.06R");
  await expect(mistakes).toContainText("Difference vs clean −3.01R");
  await expect(mistakes).toContainText("Clean baseline · +1.95R per trade · 2 trades");
});

test("a week not reviewed yet: the costliest rule is the focus card, Choose another picks a rule, and Save reads as a note", async ({ page }) => {
  await open(page, "/lab/review/2026-11-02/new");
  const mine = page.locator("section[aria-labelledby=review-yours-title]");
  const watch = mine.getByRole("group", { name: "One rule to watch next week" });
  await expect(watch).toContainText("Limit order");
  await expect(watch).toContainText("Cost you −1.99R this week (missed 1 of 2).");
  await expect(watch.getByRole("img", { name: "Kept 1 of 2" })).toBeVisible();
  // Choose another: a radio list; the suggestion can be put back.
  await watch.getByRole("button", { name: "Choose another" }).click();
  const list = watch.getByRole("radiogroup", { name: "Rule to watch" });
  await expect(list.getByRole("radio", { checked: true })).toHaveCount(1);
  await list.getByRole("radio", { name: "No rule" }).check();
  await expect(watch).toContainText("No rule picked.");
  await watch.getByRole("button", { name: "Use the suggestion" }).click();
  await expect(watch).toContainText("Cost you −1.99R");
  await watch.getByRole("button", { name: "Done choosing" }).click();

  const keep = mine.getByRole("textbox", { name: /^Keep/ });
  await keep.fill("Closing every day in the journal");
  // Enter moves to the next line; leaving with an unsaved review asks first.
  await keep.press("Enter");
  await expect(mine.getByRole("textbox", { name: /^Stop/ })).toBeFocused();
  page.once("dialog", (d) => void d.dismiss());
  await page.getByRole("navigation", { name: "Weeks" }).getByRole("link", { name: /^Week of 26 Oct/ }).click();
  await expect(page).toHaveURL(/\/lab\/review\/2026-11-02\/new$/);
  await mine.getByRole("button", { name: "Save review" }).click();
  await expect(mine.getByRole("status")).toHaveText("Review saved.");
  await expect(mine).toContainText("Week reviewed");
  await expect(mine).toContainText("Closing every day in the journal");
  await expect(mine.getByRole("button", { name: "Edit" })).toBeFocused();
  await mine.getByRole("button", { name: "Edit" }).click();
  await expect(mine.getByRole("textbox", { name: /^Keep/ })).toBeFocused();
});

test("a saved week: chips, last week's rule closed, cost bars; the recap and the Today card link to it", async ({ page }) => {
  await open(page, "/lab/review");
  const mine = page.locator("section[aria-labelledby=review-yours-title]");
  await expect(mine).toContainText("Week reviewed · Sat 14 Nov, 10:20");
  await expect(mine).toContainText("No breakeven before target.");
  const weeks = page.getByRole("navigation", { name: "Weeks" });
  await expect(weeks.getByRole("link")).toHaveCount(3);
  await expect(weeks.getByRole("link", { name: "Week of 9 Nov, reviewed" })).toHaveAttribute("aria-current", "page");
  await expect(weeks.getByRole("link", { name: "Week of 26 Oct, not reviewed" })).toBeVisible();
  const week = page.getByRole("region", { name: "The week" });
  await expect(week.locator("dl")).toContainText("Daily checks met5 of 5");
  await expect(week.locator("dl")).toContainText("Journaled days5 of 5");
  await expect(week.locator("dl")).toContainText("Discipline score95");
  const last = page.getByRole("region", { name: "Last week's rule to watch" });
  await expect(last).toContainText("Limit order");
  await expect(last).toContainText("kept 2 of 2");
  await expect(page.getByRole("list", { name: "Monday to Friday" }).getByRole("listitem")).toHaveCount(5);
  await weeks.getByRole("link", { name: /^Week of 2 Nov/ }).click();
  await expect(page).toHaveURL(/\/lab\/review\/2026-11-02$/);
  await expect(page.locator("section[aria-labelledby=review-missed]").filter({ visible: true })).toContainText("−1.99R");

  await open(page, "/lab/reports/recaps/weekly-2026-11-09");
  await page.getByRole("link", { name: "Review this week" }).click();
  await expect(page).toHaveURL(/\/lab\/review\/2026-11-09$/);

  await open(page, "/lab/app-shell/day");
  const card = page.locator("section[aria-labelledby=today]");
  await expect(card).toContainText("Rule to watch");
  await expect(card).toContainText("SLQ · Kept 1 of 1 this week");
  await expect(card.getByRole("img", { name: "Kept 1 of 1" })).toBeVisible();
});

test("a quiet week has no suggestion and no trades figures", async ({ page }) => {
  await open(page, "/lab/review/2026-10-26");
  const week = page.getByRole("region", { name: "The week" });
  await expect(week).toContainText("No trades this week.");
  await expect(week.locator("dl")).toContainText("Daily checks met3 of 5");
  await expect(week.locator("dl")).toContainText("Journaled days3 of 5");
  await expect(week).not.toContainText("Discipline score");
  await expect(page.getByRole("group", { name: "One rule to watch next week" })).toContainText("No graded trades this week, so nothing is suggested.");
});
