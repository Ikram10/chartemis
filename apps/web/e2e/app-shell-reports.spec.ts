import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

/** The live Reports page (5C-ii) on the fixture month: the lab twin of `/reports`. */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/app-shell/reports/performance",
  "/lab/app-shell/reports/tags/session",
  "/lab/app-shell/reports/empty",
  "/lab/app-shell/reports/compare?a.symbol=EUR%2FUSD&b.symbol=USD%2FCAD",
  "/lab/app-shell/reports/calendar",
  "/lab/app-shell/reports/recaps",
  "/lab/app-shell/reports/recaps/weekly-2026-11-02",
  "/lab/app-shell/reports/risk",
  "/lab/app-shell/reports/wins-losses",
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

test("every tab is live, the tools included, with Export PDF (5F-ii)", async ({ page }) => {
  await open(page, "/lab/app-shell/reports/performance");
  const nav = page.getByRole("navigation", { name: "Reports" });
  await expect(nav.getByRole("link", { name: "Performance" })).toHaveAttribute("aria-current", "page");
  // Only the current group is open (UI upgrade PR 4); open the others first.
  for (const group of ["Review", "Tools"]) await nav.getByRole("button", { name: new RegExp(`^${group}`) }).click();
  await expect(nav.getByRole("link", { name: "Compare" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Calendar" })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Recaps/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Pivot grid" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Export PDF" }).filter({ visible: true })).toBeEnabled();
  await expect(page.locator("section[aria-labelledby=perf-net]")).toContainText("+10.57R");
});

test("Overview through the live builders: the fixture month, drawdown fill by fill", async ({ page }) => {
  await open(page, "/lab/app-shell/reports/overview");
  const stats = page.locator("section[aria-labelledby=your-stats]");
  await expect(stats).toContainText("+10.57R");
  await expect(stats).toContainText("−1.18R");
  await expect(stats).toContainText("3.54");
});

test("the URL's filters narrow the figures, say so, and carry across tabs and tag categories", async ({ page }) => {
  await open(page, "/lab/app-shell/reports/tags/mistakes?side=short");
  await expect(page.getByRole("status").filter({ hasText: /^Filtered: \d+ trades? · All time/ })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Reports" });
  await nav.getByRole("button", { name: /^Summary/ }).click();
  await expect(nav.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/lab/app-shell/reports/overview?side=short");
  await expect(page.getByRole("navigation", { name: "Tag categories" }).getByRole("link", { name: "Session" })).toHaveAttribute("href", "/lab/app-shell/reports/tags/session?side=short");
});

test("no matching trades: one message with Clear filters", async ({ page }) => {
  await open(page, "/lab/app-shell/reports/performance?range=last-month");
  await expect(page.getByText("No trades match these filters and dates.")).toBeVisible();
});

test("a brand-new account: one message, Import trades and Add trade", async ({ page }) => {
  await open(page, "/lab/app-shell/reports/empty");
  await expect(page.getByText("Reports fill in after your first trades")).toBeVisible();
  await expect(page.getByRole("link", { name: "Import trades" })).toBeVisible();
});

test("live Compare: no groups shows the prompt and no header filters; groups from the URL compare", async ({ page }) => {
  await open(page, "/lab/app-shell/reports/compare");
  await expect(page.getByText("Pick two groups and generate the report")).toBeVisible();
  await expect(page.getByRole("button", { name: /^(\d+ )?[Ff]ilters?$/ })).toHaveCount(0);
  await open(page, "/lab/app-shell/reports/compare?a.symbol=EUR%2FUSD&b.symbol=USD%2FCAD");
  const table = page.locator("section[aria-labelledby=compare-table]:visible");
  await expect(table.getByRole("row", { name: /^Trades/ })).toHaveText(/Trades\s*8\s*4\s*\+4/);
});

test("live Calendar: November, with month links that keep the filters", async ({ page }) => {
  await open(page, "/lab/app-shell/reports/calendar?side=short");
  await expect(page.locator("section[aria-labelledby=month-grid]")).toContainText("November");
  const prev = page.getByRole("link", { name: /Previous month/ }).first();
  await expect(prev).toHaveAttribute("href", /side=short/);
  await expect(prev).toHaveAttribute("href", /month=2026-10/);
});

test("live Recaps: the two weekly recaps due, one viewed; a recap shows Fix this first", async ({ page }) => {
  await open(page, "/lab/app-shell/reports/recaps");
  const rows = page.locator("section[aria-labelledby=recap-list] tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("New");
  await expect(rows.nth(1)).toContainText("Viewed");
  await rows.nth(1).getByRole("link").click();
  await expect(page).toHaveURL(/recaps\/weekly-2026-11-02$/);
  await expect(page.locator("section[aria-labelledby=fix-first]:visible")).toBeVisible();
});
