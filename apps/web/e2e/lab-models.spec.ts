import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/strategies",
  "/lab/strategies/grid",
  "/lab/strategies/slq",
  "/lab/strategies/slq/rules",
  "/lab/strategies/traditional-smc/rules",
  "/lab/strategies/smc-2-0",
  "/lab/strategies/slq/taxonomy",
  "/lab/strategies/slq/trades",
  "/lab/strategies/slq/missed",
  "/lab/strategies/slq/notes",
  "/lab/strategies/slq/versions",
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

test("the sidebar says Models and the list has three flat rows", async ({ page }) => {
  await open(page, "/lab/strategies");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Models" })).toHaveAttribute("aria-current", "page");
  const table = page.getByRole("table", { name: "Models, November 2026" });
  await expect(table.getByRole("row")).toHaveCount(4);
  for (const name of ["SLQ", "Traditional SMC", "SMC 2.0"]) await expect(table.getByRole("link", { name })).toBeVisible();
});

test("privacy hides money on the list, R stays", async ({ page }) => {
  await open(page, "/lab/strategies");
  const table = page.getByRole("table", { name: "Models, November 2026" });
  await expect(table).toContainText("+12.01R");
  const group = page.getByRole("radiogroup", { name: "View mode" });
  await group.getByRole("radio", { name: "Account currency" }).click();
  await expect(table).toContainText("$");
  await group.getByRole("radio", { name: /Privacy/ }).click();
  await expect(table).not.toContainText("$");
  await expect(table).toContainText("−0.32R");
});

test("a row opens its model; tabs are links reachable by Tab", async ({ page }) => {
  await open(page, "/lab/strategies");
  await page.getByRole("table", { name: "Models, November 2026" }).getByRole("link", { name: "SLQ" }).click();
  await expect(page).toHaveURL(/\/lab\/strategies\/slq$/);
  const tabs = page.getByRole("navigation", { name: "Model sections" });
  await tabs.getByRole("link", { name: "Rules" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/slq\/rules$/);
  await expect(page.getByRole("table", { name: "Rubric stars with follow rate" }).getByRole("row")).toHaveCount(6);
});

test("Traditional SMC has no dual sweep automatic fail", async ({ page }) => {
  await open(page, "/lab/strategies/traditional-smc/rules");
  const fails = page.getByRole("table", { name: "Automatic fails for this model" });
  await expect(fails.getByRole("row")).toHaveCount(3);
  await expect(fails).not.toContainText("dual sweep");
});

test("the filters offer one Model field with No model", async ({ page }) => {
  await open(page, "/lab/dashboard?filters=open");
  await page.getByRole("tablist", { name: "Filter categories" }).getByRole("tab", { name: "Model" }).click();
  await expect(page.getByRole("checkbox", { name: "No model" })).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Filter categories" }).getByRole("tab", { name: "Strategy" })).toHaveCount(0);
});
