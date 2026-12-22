import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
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
  "/lab/settings/import-history",
  "/lab/settings/backup",
  "/lab/app-shell",
  "/lab/app-shell/accounts",
  "/lab/app-shell/with-account",
  "/lab/app-shell/archived",
  "/lab/app-shell/all-archived",
  "/lab/app-shell/selector",
  "/lab/challenge",
  "/lab/app-shell/loading",
  "/lab/challenge/states",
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

test("minimum trading days takes whole days only", async ({ page }) => {
  await open(page, "/lab/settings/accounts/ftmo-100k/edit");
  await page.getByLabel("Minimum trading days").fill("");
  await page.getByLabel("Minimum trading days").pressSequentially("4a.5");
  await expect(page.getByLabel("Minimum trading days")).toHaveValue("45");
});

test("Add custom type opens from the Type field", async ({ page }) => {
  await open(page, "/lab/settings/accounts/ftmo-100k/edit");
  await page.getByRole("button", { name: "Add custom type" }).click();
  const dialog = page.getByRole("dialog", { name: "Add custom type" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Add type" }).click();
  await expect(dialog.getByRole("status")).toContainText("nothing is saved");
});

test("changing a limit's unit clears its number", async ({ page }) => {
  await open(page, "/lab/settings/accounts/ftmo-100k/edit");
  await page.locator("#daily-mode").click();
  await page.getByRole("option", { name: "Amount ($)" }).click();
  await expect(page.locator("#daily-value")).toHaveValue("");
});

test("a saved account's currency is locked, and its base doesn't follow the initial balance", async ({ page }) => {
  await open(page, "/lab/settings/accounts/ftmo-100k/edit");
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

test("the signed-in shell shows only built screens, with no Soon, and archiving asks first", async ({ page }) => {
  await open(page, "/lab/app-shell");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/");
  await expect(nav.getByRole("link", { name: "Today" })).toHaveAttribute("href", "/today");
  await expect(nav.getByRole("link", { name: "Trading accounts" })).toHaveAttribute("href", "/settings/accounts");
  // 3R-iv (ux-review U1): unbuilt screens and controls are hidden until they work. Trades and Add trade are live from 4B-i.
  await expect(nav.getByRole("link", { name: "Trades" })).toHaveAttribute("href", "/trades");
  await expect(nav.getByRole("link", { name: "Add trade" })).toHaveAttribute("href", "/add-trade");
  await expect(nav.getByRole("link", { name: "Grade" })).toHaveAttribute("href", "/grade");
  await expect(nav.getByRole("link", { name: "Progress Tracker" })).toHaveAttribute("href", "/progress");
  await expect(nav.getByRole("link", { name: "Notebook" })).toHaveAttribute("href", "/notebook");
  await expect(nav.getByRole("link", { name: "Reports" })).toHaveAttribute("href", "/reports/performance");
  await expect(nav.getByRole("link", { name: "Backtesting" })).toHaveAttribute("href", "/backtest");
  await expect(nav.getByRole("link", { name: "Weekly review" })).toHaveAttribute("href", "/review");
  await expect(nav.getByRole("link")).toHaveCount(12);
  await expect(page.getByRole("main")).not.toContainText("Soon");
  await expect(nav).not.toContainText("Soon");
  await expect(page.getByRole("button", { name: /Add trade|Filters|Start my day/ })).toHaveCount(0);
  // P1-7 / C7: while Getting started shows, it owns the screen and the five empty KPI cards are hidden.
  await expect(page.locator("section[aria-labelledby=getting-started]")).toBeVisible();
  for (const kpi of ["Net R", "Trade win %", "Profit factor", "Expectancy", "Avg win / avg loss"]) await expect(page.getByRole("region", { name: kpi })).toHaveCount(0);

  await open(page, "/lab/app-shell/accounts");
  await page.getByRole("button", { name: "Archive FTMO 100k · Challenge" }).click();
  const dialog = page.getByRole("dialog", { name: "Archive FTMO 100k · Challenge?" });
  await expect(dialog).toContainText("Nothing is deleted");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
});

test("the FTMO account shows its limits with FTMO's terms as the source", async ({ page }) => {
  await open(page, "/lab/settings/accounts/ftmo-100k/edit");
  await expect(page.getByText("FTMO's terms (100k Challenge)")).toBeVisible();
  await expect(page.getByLabel("Percent", { exact: true }).first()).toHaveValue("5");
});

test("privacy hides balances and commission amounts", async ({ page }) => {
  await open(page, "/lab/settings/accounts");
  const table = page.getByRole("table", { name: "Your accounts" });
  await expect(table).toContainText("$100,000.00");
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(table).not.toContainText("$");
  await table.getByRole("link", { name: "FTMO 100k · Challenge" }).click();
  // The account opens on its status (3R-ii-b): money masked there too, R left showing.
  const status = page.locator("main").filter({ visible: true });
  await expect(status.getByText("Can still lose today")).toBeVisible();
  // Privacy hides money; R leads instead (Q49).
  await expect(status.getByText(/^[0-9]+[.][0-9]R$/).first()).toBeVisible();
  await expect(status.locator("section").first()).not.toContainText("$");
  await status.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByLabel("Initial balance")).toHaveValue("•••");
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

test("the account selector: mixed currencies turn the money view off, and a choice changes the label", async ({ page }) => {
  await open(page, "/lab/app-shell/selector");
  const money = page.getByRole("radio", { name: /Account currency \(off: these accounts use USD and GBP/ });
  await expect(money).toBeDisabled();
  await expect(money).toHaveText("$/£");
  await expect(page.getByText("Money view is off: these accounts use USD and GBP")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Show figures for" })).toBeVisible();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: /Show archived/ })).toBeVisible();
  await dialog.getByRole("button", { name: /Show archived/ }).click();
  await expect(dialog.getByText("FTMO 100k · First attempt")).toBeVisible();
  await dialog.getByRole("button", { name: "All active accounts" }).click();
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("button", { name: "Accounts: All accounts" })).toBeVisible();
});

test("the unit switch shows the account's currency and skips a disabled option with the arrow keys", async ({ page }) => {
  await open(page, "/lab/challenge");
  await expect(page.getByRole("radio", { name: "Account currency (USD)" })).toHaveText("$");
  await open(page, "/lab/app-shell/selector");
  await page.keyboard.press("Escape");
  const percent = page.getByRole("radio", { name: "Percent of starting balance" });
  await page.getByRole("radio", { name: "R multiple" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(percent).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "Gross pips" })).toBeFocused();
});

test("the challenge card: target reached, floors with room, days met, and money hidden in privacy", async ({ page }) => {
  await open(page, "/lab/challenge");
  const card = page.getByRole("region", { name: "FTMO 100k · Challenge" });
  await expect(card).toContainText("$110,000.00");
  await expect(card).toContainText("Reached");
  await expect(card).toContainText("12 days · minimum 4");
  await expect(card).toContainText("Firm's trading day began Thu 19 Nov, 00:00 Europe/Prague");
  await expect(card).toContainText("Europe/Prague");
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(card).not.toContainText("$");
});

test("challenge states: a hit limit, needs live equity, a limit above the base", async ({ page }) => {
  await open(page, "/lab/challenge/states");
  await expect(page.getByRole("region", { name: "Daily loss hit" })).toContainText("Limit hit");
  await expect(page.getByRole("region", { name: "Daily loss hit" })).toContainText("Over by $200.00");
  await expect(page.getByRole("region", { name: "Needs live equity" })).toContainText("Needs live equity");
  await expect(page.getByRole("region", { name: "Limit above the base" })).toContainText("Limit above the base balance");
  await expect(page.getByRole("region", { name: "Day one" })).toContainText("0 days · minimum 4");
});

test("fees and payouts: totals, add, edit and delete ask first", async ({ page }) => {
  await open(page, "/lab/settings/accounts/ftmo-100k");
  const section = page.getByRole("region", { name: "Fees and payouts" });
  await expect(section).toContainText("Net from the firm");
  await expect(section).toContainText("−$540.00");
  await section.getByRole("button", { name: "Add" }).click();
  const add = page.getByRole("dialog", { name: "Add fee or payout" });
  await add.getByRole("button", { name: "Save" }).click();
  await expect(add.getByText("Enter an amount above 0.")).toBeVisible();
  await add.getByRole("button", { name: "Cancel" }).click();
  await section.getByRole("button", { name: "Add" }).click();
  await add.getByRole("button", { name: "Save" }).click();
  await expect(add.getByLabel("Amount")).toBeFocused();
  await add.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: /Privacy/ }).click();
  await section.getByRole("button", { name: /Edit the fee/ }).click();
  await expect(page.getByRole("dialog", { name: "Edit fee" }).getByLabel("Amount")).toHaveValue("•••");
  await page.getByRole("dialog", { name: "Edit fee" }).getByRole("button", { name: "Cancel" }).click();
  await section.getByRole("button", { name: /Delete the fee/ }).click();
  const del = page.getByRole("dialog", { name: "Delete this fee?" });
  await expect(del).toContainText("can't be undone");
  await del.getByRole("button", { name: "Delete" }).click();
  await expect(del.getByRole("status")).toContainText("nothing is saved");
});
