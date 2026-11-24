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
  "/lab/app-shell",
  "/lab/app-shell/accounts",
  "/lab/app-shell/with-account",
  "/lab/app-shell/archived",
  "/lab/app-shell/all-archived",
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

test("turning on Daily loss prefills the form's defaults, all editable", async ({ page }) => {
  await open(page, "/lab/settings/accounts/add");
  await page.getByRole("switch", { name: "Daily loss rule" }).click();
  await expect(page.getByLabel("Percent", { exact: true })).toHaveValue("5");
  await expect(page.getByLabel("Measured from")).toContainText("Balance at day start");
  await expect(page.getByLabel("Resets at")).toHaveValue("00:00");
  await expect(page.getByLabel("Time zone")).toContainText("Europe/Prague");
  await expect(page.getByText("Percent of")).toHaveCount(0);
});

test("Base balance follows the initial balance until edited, and a lower base asks for a second look", async ({ page }) => {
  await open(page, "/lab/settings/accounts/add");
  await page.getByLabel("Name", { exact: true }).fill("Test account");
  await page.getByLabel("Start date").fill("2026-11-23");
  await page.getByLabel("Initial balance").fill("100000");
  await expect(page.getByLabel("Base balance")).toHaveValue("100,000");
  await page.getByLabel("Base balance").fill("");
  // Typed key by key: the field must keep focus and the whole number.
  await page.getByLabel("Base balance").pressSequentially("50000");
  await expect(page.getByLabel("Base balance")).toBeFocused();
  await expect(page.getByLabel("Base balance")).toHaveValue("50000");
  await page.getByLabel("Name", { exact: true }).focus();
  await page.getByRole("button", { name: "Check and save" }).click();
  await expect(page.getByLabel("Base balance")).toBeFocused();
  await expect(page.getByLabel("Base balance")).toHaveAttribute("data-warning", "true");
  await expect(page.getByRole("status")).toContainText("Base balance is below the initial balance");
  await page.getByRole("button", { name: "Save anyway" }).click();
  await expect(page.getByRole("status")).toContainText("Everything checks out");
});

test("Add account: Base mirrors Initial as you type, the symbol follows the currency, no unit switch", async ({ page }) => {
  await open(page, "/lab/settings/accounts/add");
  await expect(page.getByRole("radiogroup", { name: "View mode" })).toHaveCount(0);
  await page.getByLabel("Initial balance").pressSequentially("125000");
  await expect(page.getByLabel("Initial balance")).toBeFocused();
  await expect(page.getByLabel("Base balance")).toHaveValue("125,000");
  await page.locator("#acc-currency").click();
  await page.getByRole("option", { name: "EUR" }).click();
  for (const id of ["#acc-balance", "#acc-base"]) await expect(page.locator(id).locator("xpath=..")).toContainText("€");
  await expect(page.getByLabel("Name", { exact: true })).toHaveAttribute("aria-required", "true");
  await expect(page.getByLabel("Base balance")).toHaveAttribute("aria-required", "true");
});

test("minimum trading days takes whole days only", async ({ page }) => {
  await open(page, "/lab/settings/accounts/add");
  await page.getByLabel("Minimum trading days").pressSequentially("4a.5");
  await expect(page.getByLabel("Minimum trading days")).toHaveValue("45");
});

test("Add custom type opens from the Type field", async ({ page }) => {
  await open(page, "/lab/settings/accounts/add");
  await page.getByRole("button", { name: "Add custom type" }).click();
  const dialog = page.getByRole("dialog", { name: "Add custom type" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Add type" }).click();
  await expect(dialog.getByRole("status")).toContainText("nothing is saved");
});

test("a GBP account shows pounds in its money fields", async ({ page }) => {
  await open(page, "/lab/settings/accounts/add");
  await page.locator("#acc-currency").click();
  await page.getByRole("option", { name: "GBP" }).click();
  await expect(page.locator("#account-details").locator("xpath=ancestor::section")).toContainText("£");
});

test("changing a limit's unit clears its number", async ({ page }) => {
  await open(page, "/lab/settings/accounts/add");
  await page.getByRole("switch", { name: "Daily loss rule" }).click();
  await page.locator("#daily-mode").click();
  await page.getByRole("option", { name: "Amount ($)" }).click();
  await expect(page.locator("#daily-value")).toHaveValue("");
});

test("a saved account's currency is locked, and its base doesn't follow the initial balance", async ({ page }) => {
  await open(page, "/lab/settings/accounts/ftmo-100k");
  await expect(page.locator("#acc-currency")).toHaveCount(0);
  await expect(page.getByText("Set when the account was added")).toBeVisible();
  await page.getByLabel("Initial balance").fill("200000");
  await expect(page.getByLabel("Base balance")).toHaveValue("100,000");
});

test("an archived account can only be renamed or restored", async ({ page }) => {
  await open(page, "/lab/app-shell/archived");
  await expect(page.getByLabel("Name", { exact: true })).toBeEditable();
  await expect(page.locator("#acc-balance")).toHaveCount(0);
  await page.getByRole("button", { name: "Restore FTMO 100k · Challenge" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Restore", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("nothing is saved");
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveCount(0);
});

test("the signed-in shell marks unbuilt screens as Soon and archiving asks first", async ({ page }) => {
  await open(page, "/lab/app-shell");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/");
  await expect(nav.getByRole("link", { name: "Trading accounts" })).toHaveAttribute("href", "/settings/accounts");
  await expect(nav.getByRole("link", { name: /Trades.*Soon/ })).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByRole("button", { name: "Add trade (coming soon)" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Notifications (coming soon)" })).toBeDisabled();

  await open(page, "/lab/app-shell/accounts");
  await page.getByRole("button", { name: "Archive FTMO 100k · Challenge" }).click();
  const dialog = page.getByRole("dialog", { name: "Archive FTMO 100k · Challenge?" });
  await expect(dialog).toContainText("Nothing is deleted");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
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
