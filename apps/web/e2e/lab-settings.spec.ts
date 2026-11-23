import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/settings/accounts",
  "/lab/settings/accounts/add",
  "/lab/settings/accounts/ftmo-100k",
  "/lab/settings/trading",
  "/lab/settings/rules-fees",
  "/lab/settings/rules-fees/commissions",
  "/lab/settings/rules-fees/commissions/add",
  "/lab/settings/tags",
  "/lab/settings/tags/categories",
  "/lab/settings/import-history",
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

test("the avatar menu opens Settings; the Settings menu replaces the sidebar and leads back", async ({ page }) => {
  await open(page, "/lab/dashboard");
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/lab\/settings\/accounts$/);
  const menu = page.getByRole("navigation", { name: "Settings" });
  await expect(menu.getByRole("link", { name: "Accounts" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await menu.getByRole("link", { name: "Back to app" }).click();
  await expect(page).toHaveURL(/\/lab\/dashboard$/);
});

test("Add account checks the form and shows what to fix in ochre", async ({ page }) => {
  await open(page, "/lab/settings/accounts/add");
  await page.getByRole("button", { name: "Check and save" }).click();
  await expect(page.getByRole("status")).toContainText("3 fields need a look");
  await expect(page.getByText("Give the account a name.")).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
  await expect(page.getByLabel("Name", { exact: true })).toHaveAttribute("aria-describedby", "acc-name-issue");
  await page.getByRole("switch", { name: "Max loss rule" }).click();
  await expect(page.getByLabel("Static or trailing")).toBeVisible();
});

test("the FTMO account shows its limits with FTMO's terms as the source", async ({ page }) => {
  await open(page, "/lab/settings/accounts/ftmo-100k");
  await expect(page.getByText("FTMO's terms (100k Challenge)")).toBeVisible();
  await expect(page.getByLabel("Percent", { exact: true }).first()).toHaveValue("5");
});

test("privacy hides balances and commission amounts", async ({ page }) => {
  await open(page, "/lab/settings/accounts");
  const table = page.getByRole("table", { name: "Your accounts" });
  await expect(table).toContainText("$100,000.00");
  await page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: /Privacy/ }).click();
  await expect(table).not.toContainText("$");
  await table.getByRole("link", { name: "FTMO 100k · Challenge" }).click();
  await expect(page.getByLabel("Initial balance")).toHaveValue("•••");
});

test("tag search counts as you type", async ({ page }) => {
  await open(page, "/lab/settings/tags");
  await page.getByRole("searchbox", { name: "Search tags" }).or(page.getByRole("textbox", { name: "Search tags" })).fill("sweep asia");
  await expect(page.getByRole("status")).not.toContainText(/^0 tags/);
  const rows = page.getByRole("table", { name: "Tags with description and use count" }).getByRole("row");
  expect(await rows.count()).toBeGreaterThan(1);
});

test("the Add rule dialog opens with its checks", async ({ page }) => {
  await open(page, "/lab/settings/rules-fees/commissions/add");
  const dialog = page.getByRole("dialog", { name: "Add rule" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog.getByRole("alert")).toContainText("4 fields need a value");
  await expect(dialog.getByLabel("Commission")).toHaveAttribute("aria-invalid", "true");
});
