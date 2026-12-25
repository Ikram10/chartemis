import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "./test";

/** 3R-ii-b-2: Add account in three steps, the account status view, Promote and Save as blueprint. */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/settings/accounts/add",
  "/lab/settings/accounts/add/size",
  "/lab/settings/accounts/add/rules",
  "/lab/settings/accounts/ftmo-100k",
  "/lab/settings/accounts/ftmo-100k/edit",
  "/lab/settings/accounts/ftmo-100k/promote",
  "/lab/settings/accounts/ftmo-100k/promote/rules",
] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("h1").filter({ visible: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

for (const theme of THEMES)
  for (const path of ROUTES)
    test(`axe: ${path} in ${theme}`, async ({ page }) => {
      await open(page, path, theme);
      const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });

const visible = (page: Page) => page.locator("main").filter({ visible: true });

test("add an account from a blueprint, with the preview updating and Back keeping what was typed", async ({ page }) => {
  await open(page, "/lab/settings/accounts/add");
  const main = visible(page);
  // The lab opens part way through, with Prop challenge chosen.
  await expect(main.getByRole("button", { name: /Prop challenge/ })).toHaveAttribute("aria-pressed", "true");
  await expect(main.getByText("Typical values — check your firm's terms").first()).toBeVisible();
  await main.getByRole("button", { name: /Prop funded/ }).click();
  await expect(main.getByRole("button", { name: /Prop funded/ })).toHaveAttribute("aria-pressed", "true");
  await main.getByRole("button", { name: /Prop challenge/ }).click();
  await main.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL(/\/add\/size$/);
  const size = visible(page);
  await expect(size.getByRole("heading", { name: /Size and basics/ })).toBeFocused();
  // Clearing the name and continuing shows the problem and puts focus on the field.
  await size.getByRole("textbox", { name: "Name" }).fill("");
  await size.getByRole("button", { name: "Continue" }).click();
  await expect(size.getByRole("textbox", { name: "Name" })).toBeFocused();
  await expect(size.getByText("Give the account a name.")).toBeVisible();
  await size.getByRole("textbox", { name: "Name" }).fill("50k Challenge · Phase 1");
  await size.getByRole("button", { name: "50k" }).click();
  await expect(size.getByRole("button", { name: "50k" })).toHaveAttribute("aria-pressed", "true");
  const preview = size.getByRole("complementary", { name: "Preview" });
  await expect(preview.getByText("50k Challenge · Phase 1")).toBeVisible();
  // R leads by default (R mode); your own 2% daily stop on 50k is $1,000, 2R at 1% risk, and comes before the firm's 5%.
  await expect(preview.getByText("2.0R", { exact: true })).toBeVisible();
  await expect(preview.getByText(/\$1,000\.00 at 1% risk/)).toBeVisible();
  await expect(preview.getByText(/Your 2% daily stop comes first\./)).toBeVisible();
  await expect(preview.getByText(/Room \$2,500\.00 · 5\.0R/)).toBeVisible();
  await size.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL(/\/add\/rules$/);
  const rules = visible(page);
  await expect(rules.getByRole("switch", { name: "A daily loss limit" })).toBeChecked();
  await expect(rules.getByRole("switch", { name: "A weekly target" })).not.toBeChecked();
  // Switching a limit to an amount converts it through the base: 5% of $50,000 is $2,500.
  await rules.locator("#flow-dailyLoss-unit").click();
  await page.getByRole("option", { name: "$" }).click();
  await expect(rules.getByRole("textbox", { name: "Daily loss" })).toHaveValue("2500");
  // A profit target turned off leaves the preview, and comes back with its value.
  await rules.getByRole("switch", { name: "A profit target" }).click();
  await expect(rules.getByRole("complementary", { name: "Preview" }).getByText("Profit target")).toHaveCount(0);
  await rules.getByRole("switch", { name: "A profit target" }).click();
  await expect(rules.getByRole("textbox", { name: "Profit target" })).toHaveValue("10");
  await rules.getByRole("button", { name: "Show advanced" }).click();
  await expect(rules.getByLabel("Base balance")).toBeVisible();

  await rules.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/add\/size$/);
  await expect(visible(page).getByRole("textbox", { name: "Name" })).toHaveValue("50k Challenge · Phase 1");
  await visible(page).getByRole("button", { name: "Continue" }).click();
  await visible(page).getByRole("button", { name: "Create account" }).click();
  const done = visible(page).getByRole("status").filter({ hasText: "would be created" });
  await expect(done).toBeFocused();
  await expect(visible(page).getByRole("button", { name: "Created" })).toBeDisabled();
});

test("choosing a blueprint again shows its values in the rule fields, not the old typed ones", async ({ page }) => {
  await open(page, "/lab/settings/accounts/add/rules");
  const rules = visible(page);
  await rules.getByRole("textbox", { name: "Max loss" }).fill("8");
  await rules.getByRole("link", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/add\/size$/);
  await visible(page).getByRole("link", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/add$/);
  await visible(page).getByRole("button", { name: /Prop challenge/ }).click();
  await visible(page).getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/add\/size$/);
  await visible(page).getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/add\/rules$/);
  await expect(visible(page).getByRole("textbox", { name: "Max loss" })).toHaveValue("10");
});

test("the blueprint cards are reachable by keyboard", async ({ page }) => {
  await open(page, "/lab/settings/accounts/add");
  const card = visible(page).getByRole("button", { name: /Personal broker/ });
  await card.focus();
  await page.keyboard.press("Enter");
  await expect(card).toHaveAttribute("aria-pressed", "true");
});

test("the account opens on its status, with Edit, Save as blueprint and Promote", async ({ page }) => {
  await open(page, "/lab/settings/accounts/ftmo-100k");
  const main = visible(page);
  await expect(main.getByText("Can still lose today")).toBeVisible();
  await expect(main.getByText("Target reached and minimum days met: ready to promote.")).toBeVisible();
  await expect(main.getByText("Reach 10% ($10,000.00) profit to pass.")).toBeVisible();
  await expect(main.getByRole("link", { name: "Edit" })).toHaveAttribute("href", "/lab/settings/accounts/ftmo-100k/edit");

  await main.getByRole("button", { name: "Save as blueprint" }).click();
  const dialog = page.getByRole("dialog", { name: "Save as blueprint" });
  await dialog.getByLabel("Blueprint name").fill("100k challenge (mine)");
  await dialog.getByRole("button", { name: "Save blueprint" }).click();
  await expect(dialog.getByText("You already have a blueprint with this name.")).toBeVisible();
  await dialog.getByLabel("Blueprint name").fill("My 100k");
  await dialog.getByRole("button", { name: "Save blueprint" }).click();
  await expect(main.getByRole("status").filter({ hasText: "Saved as the blueprint My 100k" })).toBeVisible();
  await expect(main.getByRole("button", { name: "Save as blueprint" })).toBeFocused();

  await main.getByRole("link", { name: "Promote" }).click();
  await expect(page).toHaveURL(/\/promote$/);
  const promote = visible(page);
  await expect(promote.getByRole("heading", { name: /Promote FTMO 100k · Challenge · Step 1 of 2/ })).toBeVisible();
  await expect(promote.getByRole("textbox", { name: "Name" })).toHaveValue("FTMO 100k · Challenge · Next");
  await expect(promote.getByText("USD · kept from the account")).toBeVisible();
  await promote.getByRole("button", { name: "Continue" }).click();
  await expect(visible(page).getByRole("button", { name: "Create and archive the old account" })).toBeVisible();
});
