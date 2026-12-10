import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/reports/what-if?target=2", "/lab/reports/pivot", "/lab/reports/custom-stats?cond=after-losses&n=1", "/lab/app-shell/reports/what-if?target=2", "/lab/app-shell/reports/pivot", "/lab/app-shell/reports/custom-stats?cond=after-losses&n=1"] as const;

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

test("What-If: target 2R from the URL, labelled hypothetical, with the counts", async ({ page }) => {
  await open(page, "/lab/reports/what-if?target=2");
  await expect(page.getByText("Hypothetical: your trades aren't changed.").filter({ visible: true })).toBeVisible();
  const table = page.locator("section[aria-labelledby=what-if-figures]:visible");
  await expect(table.getByRole("row", { name: /^Net R/ })).toContainText("+10.57R");
  await expect(table.getByRole("row", { name: /^Net R/ })).toContainText("+4.32R");
  await expect(table.getByText(/3 capped at the target/)).toBeVisible();
});

test("What-If: leaving out a model writes it to the URL", async ({ page }) => {
  await open(page, "/lab/reports/what-if");
  await page.getByRole("checkbox", { name: "SLQ" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/skip=SLQ/);
  await expect(page.locator("section[aria-labelledby=what-if-figures]:visible").getByText(/6 left out by model/)).toBeVisible();
});

test("Custom stats: after a loss lists the five trades, linked", async ({ page }) => {
  await open(page, "/lab/reports/custom-stats?cond=after-losses&n=1");
  const list = page.locator("section[aria-labelledby=custom-trades]:visible");
  await expect(list.getByRole("link")).toHaveCount(5);
});

test("Tools: the three tools are reachable from the Reports sub-nav", async ({ page }) => {
  await open(page, "/lab/reports/performance");
  const nav = page.getByRole("navigation", { name: "Reports" });
  // Other groups fold until opened (UI upgrade PR 4).
  await nav.getByRole("button", { name: /^Tools/ }).click();
  await nav.getByRole("link", { name: "Pivot grid" }).click();
  await expect(page).toHaveURL(/\/lab\/reports\/pivot/);
});

test("Export PDF: printing hides the bars and controls and shows the export slogan; privacy stays", async ({ page }) => {
  await open(page, "/lab/reports/performance");
  await expect(page.getByRole("button", { name: "Export PDF" }).filter({ visible: true })).toBeEnabled();
  await page.getByRole("button", { name: /Privacy/ }).click();
  await page.emulateMedia({ media: "print" });
  await expect(page.getByText("Your strategy, immortalized.")).toBeVisible();
  // The page prints what's on screen: with privacy on, money stays masked.
  expect(await page.locator("main").innerText()).not.toMatch(/\$\d/);
  await expect(page.getByRole("navigation", { name: "Reports" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Export PDF" })).toBeHidden();
});

test("Live twin: What-If with a target judged on exit prices, and Export PDF on the nav", async ({ page }) => {
  await open(page, "/lab/app-shell/reports/what-if?target=2");
  const table = page.locator("section[aria-labelledby=what-if-figures]:visible");
  await expect(table.getByRole("row", { name: /^Net R/ })).toContainText("+4.32R");
  await expect(table.getByText(/1 closed at the target already/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Export PDF" }).filter({ visible: true })).toBeEnabled();
});
