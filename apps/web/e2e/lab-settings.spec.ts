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
  "/lab/settings/tags/versions",
  "/lab/settings/tags/versions/2",
  "/lab/settings/tags/edit",
  "/lab/settings/tags/edit/publish",
  "/lab/settings/tags/edit/refused",
  "/lab/settings/tags/draft-open",
  "/lab/settings/import-history",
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
  // The approved Gate D empty Dashboard: Filters, date range and Start my day shown, disabled until trades exist.
  await expect(page.getByRole("button", { name: /Filters.*coming soon/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: /Start my day.*coming soon/ })).toBeDisabled();
  for (const kpi of ["Net result", "Trade win %", "Profit factor", "Day win %", "Avg win / avg loss"]) await expect(page.getByRole("region", { name: kpi })).toContainText("no data yet");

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
  await expect(page.getByRole("radio", { name: /Privacy/ })).toBeFocused();
});

test("the challenge card: target reached, floors with room, days met, and money hidden in privacy", async ({ page }) => {
  await open(page, "/lab/challenge");
  const card = page.getByRole("region", { name: "FTMO 100k · Challenge" });
  await expect(card).toContainText("$110,000.00");
  await expect(card).toContainText("Reached");
  await expect(card).toContainText("12 days · minimum 4");
  await expect(card).toContainText("Firm's trading day began Thu 19 Nov, 00:00 Europe/Prague");
  await expect(card).toContainText("Europe/Prague");
  await page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: /Privacy/ }).click();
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
  await page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: /Privacy/ }).click();
  await section.getByRole("button", { name: /Edit the fee/ }).click();
  await expect(page.getByRole("dialog", { name: "Edit fee" }).getByLabel("Amount")).toHaveValue("•••");
  await page.getByRole("dialog", { name: "Edit fee" }).getByRole("button", { name: "Cancel" }).click();
  await section.getByRole("button", { name: /Delete the fee/ }).click();
  const del = page.getByRole("dialog", { name: "Delete this fee?" });
  await expect(del).toContainText("can't be undone");
  await del.getByRole("button", { name: "Delete" }).click();
  await expect(del.getByRole("status")).toContainText("nothing is saved");
});

/* ------------------------------------------------------------ taxonomy editing (3C-ii) ------------------------------------------------------------ */

test("Edit tags opens the draft editor; only the categories the draft changes start open", async ({ page }) => {
  await open(page, "/lab/settings/tags");
  await page.getByRole("link", { name: "Edit tags" }).click();
  await expect(page).toHaveURL(/\/lab\/settings\/tags\/edit$/);
  await expect(page.getByRole("heading", { name: "Edit tags and categories" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^News/ })).toHaveAttribute("aria-expanded", "true");
  const setups = page.getByRole("button", { name: /^Setups/ });
  await expect(setups).toHaveAttribute("aria-expanded", "false");
  await setups.click();
  await expect(setups).toHaveAttribute("aria-expanded", "true");
  // Q110: a pick-group tag can't be removed, and a kept setup's model is fixed.
  await expect(page.getByRole("button", { name: /Remove tag \d+, pro trend/ })).toBeDisabled();
  await expect(page.getByRole("combobox", { name: "Setup of" })).toHaveCount(0);
  await open(page, "/lab/settings/tags/draft-open");
  await expect(page.getByRole("link", { name: "Continue draft" })).toBeVisible();
});

test("the taxonomy publish dialog shows the rename as one change, and Publish needs a note", async ({ page }) => {
  await open(page, "/lab/settings/tags/edit/publish");
  const dialog = page.getByRole("dialog", { name: "Publish taxonomy version 2" });
  await expect(dialog).toBeVisible();
  const changes = dialog.getByRole("list", { name: "Changes" });
  await expect(changes.getByRole("listitem")).toHaveCount(3);
  await expect(changes).toContainText("News / no news: name");
  const publish = dialog.getByRole("button", { name: "Publish version 2" });
  await expect(publish).toBeDisabled();
  await dialog.getByLabel("Change note").fill("Sample note");
  await expect(publish).toBeEnabled();
  await publish.click();
  await expect(dialog.getByRole("status").filter({ hasText: "Lab preview" })).toBeVisible();
});

test("narrowing a fail's Mistakes tag off its model is refused at publish (Q55 in reverse)", async ({ page }) => {
  await open(page, "/lab/settings/tags/edit/refused");
  await page.getByRole("button", { name: "Publish…" }).click();
  const problems = page.getByRole("group", { name: /to fix before publishing/ });
  await expect(problems).toContainText('The Mistakes tag "wrong trigger" is added by an automatic fail on Traditional SMC, so it must stay used there.');
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a blank tag name stops saving and takes focus; a removed tag comes back with Undo", async ({ page }) => {
  await open(page, "/lab/settings/tags/edit");
  const name = page.getByRole("textbox", { name: "Tag 5" });
  await expect(name).toHaveValue("sample tag");
  await name.fill("");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("group", { name: "One thing to fix before saving" })).toContainText("News, tag 5 needs a name.");
  await expect(name).toBeFocused();
  await name.fill("sample tag");
  await page.getByRole("button", { name: "Remove tag 5, sample tag" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Tag sample tag removed." })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("textbox", { name: "Tag 5" })).toHaveValue("sample tag");
});

test("a taxonomy version is read only and lists every tag", async ({ page }) => {
  await open(page, "/lab/settings/tags/versions/2");
  await expect(page.getByRole("heading", { name: "Tags version 2" })).toBeVisible();
  await expect(page.getByText("Sample · not published")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Copy for the docs" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "dual sweep violation" })).toBeVisible();
});
