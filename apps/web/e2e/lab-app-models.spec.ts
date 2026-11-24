import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** The real Models pages (Phase 3B) on the lab's seeded rows: what a new account sees after its first visit. */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/app-shell/models",
  "/lab/app-shell/models/slq",
  "/lab/app-shell/models/slq/rules",
  "/lab/app-shell/models/traditional-smc/taxonomy",
  "/lab/app-shell/models/slq/trades",
  "/lab/app-shell/models/slq/missed",
  "/lab/app-shell/models/slq/versions",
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
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
      expect(summary).toEqual([]);
    });
  }
}

test("the list shows the three seeded models with no figures, and links to their rules", async ({ page }) => {
  await open(page, "/lab/app-shell/models");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Models" })).toHaveAttribute("aria-current", "page");
  const card = page.getByRole("region", { name: "Your models" });
  for (const name of ["SLQ", "Traditional SMC", "SMC 2.0"]) await expect(card.getByRole("link", { name, exact: true })).toBeVisible();
  await expect(card).not.toContainText("0R");
  await card.getByRole("link", { name: "View the SLQ rules" }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/models\/slq\/rules$/);
});

test("a model before any trade: every figure is a dash, never a zero result", async ({ page }) => {
  await open(page, "/lab/app-shell/models/slq");
  const header = page.getByRole("region", { name: "SLQ" });
  await expect(header).toContainText("Version 1 · rubric v3.5");
  await expect(header.getByText("no data yet")).toHaveCount(6);
  await expect(page.getByRole("main")).not.toContainText(/[+−-]?0\.00R|0%/);
});

test("the rules tab shows the seeded rubric and automatic fails", async ({ page }) => {
  await open(page, "/lab/app-shell/models/slq/rules");
  const rubric = page.getByRole("table", { name: "Rubric stars with follow rate" });
  await expect(rubric.getByRole("row")).toHaveCount(6);
  await expect(rubric).toContainText("Exactly one side of the reference range swept");
  const fails = page.getByRole("table", { name: "Automatic fails for this model" });
  await expect(fails.getByRole("row")).toHaveCount(4);
  await open(page, "/lab/app-shell/models/traditional-smc/rules");
  await expect(page.getByRole("table", { name: "Automatic fails for this model" }).getByRole("row")).toHaveCount(3);
});

test("versions show version 1 and where it was seeded from", async ({ page }) => {
  await open(page, "/lab/app-shell/models/slq/versions");
  const table = page.getByRole("table", { name: "Model versions" });
  await expect(table).toContainText("Version 1");
  await expect(table).toContainText("24 Nov 2026");
  await expect(table).toContainText("Seeded from audit rubric v3.5 §1");
});

test("tabs are links reachable by keyboard, and trade actions wait for trades", async ({ page }) => {
  await open(page, "/lab/app-shell/models/slq");
  const tabs = page.getByRole("navigation", { name: "Model sections" });
  await tabs.getByRole("link", { name: "Executed trades" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/lab\/app-shell\/models\/slq\/trades$/);
  await expect(page.getByRole("button", { name: /Import trades/ })).toBeDisabled();
});
