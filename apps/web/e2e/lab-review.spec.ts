import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/review",
  "/lab/review/2026-11-09/new",
  "/lab/review/2026-11-02",
  "/lab/review/2026-10-26",
  "/lab/review/sample-full",
  "/lab/review/sample-incomplete",
] as const;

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

test("a week not reviewed yet: C01 counts, WatchPicker rule filter (W5 A), and Save reads as a note", async ({ page }) => {
  await open(page, "/lab/review/2026-11-02/new");
  const mine = page.locator("section[aria-labelledby=review-yours-title]");
  const watch = mine.getByRole("group", { name: "One rule to watch next week" });
  await expect(watch).toContainText("Limit order");
  await expect(watch).toContainText("Cost you −1.99R this week (missed 1, kept 1).");
  await expect(watch.getByRole("img", { name: "Kept 1 of 2" })).toBeVisible();

  // Choose another: radio list with W5 A client-side filter (> 12 rules).
  await watch.getByRole("button", { name: "Choose another" }).click();
  const filter = watch.getByRole("searchbox", { name: "Filter rules" });
  await expect(filter).toBeVisible();
  await filter.fill("DXY");
  const list = watch.getByRole("radiogroup", { name: "Rule to watch" });
  const filteredRadios = list.getByRole("radio");
  expect(await filteredRadios.count()).toBeGreaterThan(0);
  expect(await filteredRadios.count()).toBeLessThan(10);
  await filter.fill("");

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

test("a saved week: chips, last week's rule closed, 1-slot spotlight skips absent categories, cost bars with kept/missed counts", async ({ page }) => {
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
  await expect(last.getByRole("link", { name: "Last week" })).toHaveAttribute("href", "/lab/review/2026-11-02");

  // Spotlight on 9 Nov: only Disciplined loss renders (absent categories omitted).
  const spotlight = page.getByRole("region", { name: "Trades to look at" });
  await expect(spotlight).toContainText("Disciplined loss");
  await expect(spotlight).toContainText("All rules kept");
  await expect(spotlight).toContainText("9 Nov · EUR/USD short · SLQ");
  await expect(spotlight).not.toContainText("Profitable rule break");
  await expect(spotlight).not.toContainText("Recurring mistake");

  await expect(page.getByRole("list", { name: "Monday to Friday" }).getByRole("listitem")).toHaveCount(5);
  await weeks.getByRole("link", { name: /^Week of 2 Nov/ }).click();
  await expect(page).toHaveURL(/\/lab\/review\/2026-11-02$/);
  const missed = page.locator("section[aria-labelledby=review-missed]").filter({ visible: true });
  await expect(missed).toContainText("−1.99R");
  await expect(missed).toContainText("1 kept · 1 missed");

  await open(page, "/lab/reports/recaps/weekly-2026-11-09");
  await page.getByRole("link", { name: "Review this week" }).click();
  await expect(page).toHaveURL(/\/lab\/review\/2026-11-09$/);

  await open(page, "/lab/app-shell/day");
  const card = page.locator("section[aria-labelledby=today]");
  await expect(card).toContainText("Rule to watch");
  await expect(card).toContainText("SLQ · Kept 1 of 1 this week");
  await expect(card.getByRole("img", { name: "Kept 1 of 1" })).toBeVisible();
});

test("sample-full: all 3 spotlight slots, W3 A evidence links, privacy note redaction, W1 A deduplication, and LastWatch misses", async ({ page }) => {
  await open(page, "/lab/review/sample-full");

  const last = page.getByRole("region", { name: "Last week's rule to watch" });
  await expect(last).toContainText("kept 2 of 4 · 2 missed");
  await expect(last.getByRole("link", { name: "Inspect 2 misses" })).toBeVisible();

  const spotlight = page.getByRole("region", { name: "Trades to look at" });
  await expect(spotlight.getByRole("listitem")).toHaveCount(3);
  await expect(spotlight).toContainText("Profitable rule break");
  await expect(spotlight).toContainText("16 Nov · EUR/USD short · SLQ");
  await expect(spotlight).toContainText("Disciplined loss");
  await expect(spotlight).toContainText("All rules kept");
  await expect(spotlight).toContainText("17 Nov · EUR/USD short · SLQ");
  await expect(spotlight).toContainText("Recurring mistake");
  await expect(spotlight).toContainText("Market chased");
  await expect(spotlight).toContainText("× 2 this week");
  await expect(spotlight).toContainText("18 Nov · EUR/USD short · SLQ");
  await expect(spotlight).toContainText("Screenshots (2)");
  await expect(spotlight).toContainText("Screenshots (1)");
  await expect(spotlight).toContainText("entered London sweep before DXY confirmed");
  await expect(spotlight.getByRole("link", { name: "View all 2 trades with market chased" })).toBeVisible();

  // Privacy mode redacts note excerpts while keeping R and Note links.
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(spotlight).not.toContainText("entered London sweep before DXY confirmed");
  await expect(spotlight).toContainText("Note excerpt hidden in privacy mode.");
  await expect(spotlight).toContainText("+1.95R");
  await expect(spotlight.getByRole("link", { name: "Note" }).first()).toBeVisible();
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(spotlight).toContainText("entered London sweep before DXY confirmed");

  // W1 A deduplication: 16 Nov and 18 Nov are in Spotlight, so only 19 Nov remains in lower card.
  const other = page.getByRole("region", { name: "Other rule breaks and mistakes" });
  await expect(other).toContainText("19 Nov · USD/CAD short · SLQ");
  await expect(other).not.toContainText("16 Nov · EUR/USD short · SLQ");
  await expect(other).not.toContainText("18 Nov · EUR/USD short · SLQ");
});

test("sample-incomplete: ungraded prompt never blocks review, Passed model 4/5 badge, and W2 B 4-week fallback", async ({ page }) => {
  await open(page, "/lab/review/sample-incomplete");

  const week = page.getByRole("region", { name: "The week" });
  await expect(week).toContainText("2 of 4 trades not graded yet");
  await expect(week.getByRole("link", { name: "Grade remaining" })).toBeVisible();

  const spotlight = page.getByRole("region", { name: "Trades to look at" });
  await expect(spotlight).toContainText("From 2 of 4 graded trades");
  await expect(spotlight).toContainText("Passed model · 4/5");
  await expect(spotlight).toContainText("× 1 this week · 3rd time in 4 weeks");

  // Incomplete grades never block writing or saving the review.
  const mine = page.locator("section[aria-labelledby=review-yours-title]");
  await mine.getByRole("textbox", { name: /^Keep/ }).fill("Wait for limit fills");
  await mine.getByRole("button", { name: "Save review" }).click();
  await expect(mine.getByRole("status")).toHaveText("Review saved.");
});

test("a quiet week has no suggestion, shows zero-trade LastWatch, and offers 1-click carry-over", async ({ page }) => {
  await open(page, "/lab/review/2026-10-26");
  const week = page.getByRole("region", { name: "The week" });
  await expect(week).toContainText("No trades this week.");
  await expect(week.locator("dl")).toContainText("Daily checks met3 of 5");
  await expect(week.locator("dl")).toContainText("Journaled days3 of 5");
  await expect(week).not.toContainText("Discipline score");
  const last = page.getByRole("region", { name: "Last week's rule to watch" });
  await expect(last).toContainText("No trades this week");
  const watch = page.getByRole("group", { name: "One rule to watch next week" });
  await expect(watch).toContainText("No graded trades this week, so nothing is suggested.");
  await watch.getByRole("button", { name: "Keep watching last week's rule" }).click();
  await expect(watch).toContainText("Limit order.");
});

test("mobile 375px: zero overflow, 5-row weekday strip (W4 A), dynamic jump link, clear InfoTip, and tap-to-pin LowSamplePill", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });

  // Saved week uses "View your review" jump link.
  await open(page, "/lab/review", "midnight");
  await expect(page.getByRole("link", { name: "View your review" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // Sample full week at 375px: zero overflow, 5 vertical rows in DayStrip (same x, increasing y).
  await open(page, "/lab/review/sample-full", "marble");
  await expect(page.getByRole("link", { name: "Write your review" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const items = page.getByRole("list", { name: "Monday to Friday" }).getByRole("listitem");
  await expect(items).toHaveCount(5);
  const boxes = await Promise.all([0, 1, 2, 3, 4].map((i) => items.nth(i).boundingBox()));
  for (let i = 1; i < boxes.length; i++) {
    expect(Math.abs(boxes[i]!.x - boxes[0]!.x)).toBeLessThan(2);
    expect(boxes[i]!.y).toBeGreaterThan(boxes[i - 1]!.y);
  }

  // InfoTip near top of viewport clears sticky 56px mobile header (F5).
  const tipBtn = page.getByRole("button", { name: "How rule cost is worked out" });
  await tipBtn.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    window.scrollBy(0, rect.top - 72);
  });
  await tipBtn.click();
  const headerBox = await page.locator("header").first().boundingBox();
  const tooltip = page.getByRole("tooltip").filter({ visible: true }).first();
  await expect(tooltip).toBeVisible();
  const tipBox = await tooltip.boundingBox();
  expect(tipBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height - 1);
  await tipBtn.click();

  // LowSamplePill tap-to-pin opens and stays open on mobile (F6).
  const lowPill = page.getByRole("button", { name: /Low sample/ }).first();
  await lowPill.click();
  await expect(page.getByRole("tooltip").filter({ visible: true }).first()).toBeVisible();
});
