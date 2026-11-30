import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/reports/compare",
  "/lab/reports/compare/empty",
  "/lab/reports/calendar",
  "/lab/reports/recaps",
  "/lab/reports/recaps/weekly-2026-11-02",
  "/lab/reports/recaps/monthly-2026-11-01",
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
      const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
      expect(summary).toEqual([]);
    });
  }
}

test("Compare: EUR/USD (8 trades) against USD/CAD (4 trades); Reset shows the empty state", async ({ page }) => {
  await open(page, "/lab/reports/compare");
  const table = page.locator("section[aria-labelledby=compare-table]");
  await expect(table.getByRole("row", { name: /^Trades/ })).toHaveText(/Trades\s*8\s*4\s*4/);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByText("Pick two groups and generate the report")).toBeVisible();
  await page.getByRole("button", { name: "Generate report" }).click();
  await expect(table).toBeVisible();
});

test("Calendar: the year marks November's 12 trading days; the month shows the net", async ({ page }) => {
  await open(page, "/lab/reports/calendar");
  const year = page.locator("section[aria-labelledby=year-grid]");
  await expect(year.getByRole("button", { name: /November: (win|loss|breakeven)/ })).toHaveCount(12);
  await expect(year.getByRole("button", { name: /November: breakeven/ })).toHaveCount(3);
  await expect(page.locator("section[aria-labelledby=month-grid]")).toContainText("+10.57R");
});

test("Recaps: the sample monthly and two weekly recaps; a weekly recap has Fix this first", async ({ page }) => {
  await open(page, "/lab/reports/recaps");
  const rows = page.locator("section[aria-labelledby=recap-list] tbody tr");
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("Sample");
  await page.getByRole("radio", { name: "Weekly Recap" }).click();
  await expect(rows).toHaveCount(2);
  await rows.last().getByRole("link").click();
  await expect(page).toHaveURL(/recaps\/weekly-2026-11-02$/);
  await expect(page.locator("section[aria-labelledby=fix-first]")).toContainText("market chased");
  await expect(page.locator("section[aria-labelledby=recap-title]")).toContainText("Computed from your trades");
});

test("Recap privacy: R shows, money does not", async ({ page }) => {
  await open(page, "/lab/reports/recaps/monthly-2026-11-01");
  await page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: /Privacy/ }).click();
  await expect(page.locator("section[aria-labelledby=recap-title]")).toContainText("+10.57R");
  await expect(page.getByRole("main")).not.toContainText(/\$\d/);
});

test("Recap: Fix this first is greyed with its sample sizes; rule breaks give their reason", async ({ page }) => {
  await open(page, "/lab/reports/recaps/monthly-2026-11-01");
  const fix = page.locator("section[aria-labelledby=fix-first]");
  await expect(fix).toContainText("Low sample");
  await expect(fix).toContainText("n = 1 mistake trade, baseline n = 6 clean trades");
  const breaks = page.locator("section[aria-labelledby=rule-breaks]");
  await expect(breaks).toContainText("Hard rule missed: DXY swept and closed back inside on M15, before entry.");
  await expect(breaks).toContainText("Stars II, IV failed");
});

test("Compare: no losses reads as such, not as 0.00R", async ({ page }) => {
  await open(page, "/lab/reports/compare");
  const row = page.locator("section[aria-labelledby=compare-table]").getByRole("row", { name: /^Average loss/ });
  await expect(row).toContainText("— no losses");
  await expect(row).not.toContainText("0.00R");
});
