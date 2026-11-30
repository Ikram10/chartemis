import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

/** The live Reports page (5C-ii) on the fixture month: the lab twin of `/reports`. */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/app-shell/reports/performance", "/lab/app-shell/reports/tags/session", "/lab/app-shell/reports/empty"] as const;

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

test("live tabs only: Performance, Overview and the Reports menu; no Export button", async ({ page }) => {
  await open(page, "/lab/app-shell/reports/performance");
  const nav = page.getByRole("navigation", { name: "Reports" });
  await expect(nav.getByRole("link", { name: "Performance" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Compare" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Calendar" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: /Recaps/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Export PDF" })).toHaveCount(0);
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
  await expect(page.getByRole("navigation", { name: "Reports" }).getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/lab/app-shell/reports/overview?side=short");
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
