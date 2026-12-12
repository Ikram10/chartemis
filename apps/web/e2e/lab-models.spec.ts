import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

/** 3R-i-b: the new Models lab (in-memory, nothing saved). */
const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/models",
  "/lab/models/empty",
  "/lab/models/new",
  "/lab/models/slq",
  "/lab/models/slq/rules",
  "/lab/models/traditional-smc/rules",
  "/lab/models/slq/rules/failed",
  "/lab/models/slq/rules/conflict",
  "/lab/models/slq/trades",
  "/lab/settings/tags",
];

for (const theme of THEMES)
  for (const route of ROUTES)
    test(`axe: ${route} in ${theme}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
      await page.goto(route);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });

const ruleRow = (page: Page, label: string) => page.getByLabel(label, { exact: true }).locator("xpath=ancestor::li[1]");

test("reword a rule: asked, saved as the same rule, and Undo puts it back", async ({ page }) => {
  await page.goto("/lab/models/slq/rules");
  const text = page.getByLabel("Rule 2 in Execution & Risk", { exact: true });
  await expect(text).toHaveValue("Limit order.");
  await text.fill("Resting limit order.");
  await text.press("Tab");
  const ask = page.getByRole("group", { name: "What did this edit change?" });
  await expect(ask.getByRole("button", { name: "Same rule, clearer words" })).toBeFocused();
  await ask.getByRole("button", { name: "Same rule, clearer words" }).click();
  await expect(page.getByRole("status").filter({ hasText: "All changes saved" })).toBeVisible();
  await page.getByRole("button", { name: /^Undo\s*,\s*Saved "Resting limit order\."$/ }).click();
  await expect(text).toHaveValue("Limit order.");
});

test("a reworded rule that names a different condition becomes a new rule; one Undo puts it back (Q177)", async ({ page }) => {
  await page.goto("/lab/models/slq/rules");
  const text = page.getByLabel("Rule 2 in Execution & Risk", { exact: true });
  await text.fill("Market order on the close.");
  await text.press("Tab");
  await page.getByRole("button", { name: "A different condition" }).click();
  await expect(page.getByRole("status").first()).toContainText("Saved as a new rule");
  await expect(text).toHaveValue("Market order on the close.");
  await page.getByRole("button", { name: /^Undo\s*,\s*Replaced "Limit order\." with a new rule$/ }).click();
  await expect(page.getByLabel("Rule 2 in Execution & Risk", { exact: true })).toHaveValue("Limit order.");
});

test("Cancel on the reword question puts the old wording back", async ({ page }) => {
  await page.goto("/lab/models/slq/rules");
  const text = page.getByLabel("Rule 2 in Execution & Risk", { exact: true });
  await text.fill("Something else.");
  await text.press("Tab");
  await expect(page.getByRole("button", { name: "Same rule, clearer words" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Rule 2 in Execution & Risk", { exact: true })).toHaveValue("Limit order.");
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
});

test("Enter adds the next rule, empty and focused; left empty, it disappears", async ({ page }) => {
  await page.goto("/lab/models/slq/rules");
  const last = page.getByLabel("Rule 4 in Execution & Risk", { exact: true });
  await last.focus();
  await last.press("Enter");
  const added = page.getByLabel("Rule 5 in Execution & Risk", { exact: true });
  await expect(added).toHaveValue("");
  await expect(added).toHaveAttribute("placeholder", "New rule");
  await expect(added).toBeFocused();
  await added.press("Escape");
  await expect(page.getByLabel("Rule 5 in Execution & Risk", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
});

test("Escape cancels an edit: nothing is saved", async ({ page }) => {
  await page.goto("/lab/models/slq/rules");
  const text = page.getByLabel("Rule 2 in Execution & Risk", { exact: true });
  await text.click();
  await text.press("End");
  await text.pressSequentially(" OOPS");
  await text.press("Escape");
  await expect(text).toHaveValue("Limit order.");
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
});

test("change a rule's kind to Hard rule, and toggle a graded section", async ({ page }) => {
  await page.goto("/lab/models/slq/rules");
  const row = ruleRow(page, "Rule 2 in Execution & Risk");
  await row.getByRole("button", { name: /^Kind: Check/ }).click();
  await page.getByRole("menuitemradio", { name: /Hard rule/ }).click();
  await expect(row.getByRole("button", { name: /^Kind: Hard rule/ })).toBeVisible();

  const graded = page.getByRole("switch", { name: "Graded section: Context & Window" });
  await expect(graded).toBeChecked();
  await graded.click();
  await expect(graded).not.toBeChecked();
});

test("Alt+Up moves a rule and says where it went", async ({ page }) => {
  await page.goto("/lab/models/slq/rules");
  await page.getByRole("button", { name: 'Reorder "Limit order.". Space to pick up, arrows to move, or Alt+arrow.' }).focus();
  await page.keyboard.press("Alt+ArrowUp");
  await expect(page.getByLabel("Rule 1 in Execution & Risk", { exact: true })).toHaveValue("Limit order.");
  await expect(page.getByRole("status").first()).toContainText("Rule moved to position 1 of 4.");
});

test("New model → From template → Traditional SMC opens the copy's rules", async ({ page }) => {
  await page.goto("/lab/models");
  await page.getByRole("button", { name: "New model" }).click();
  await page.getByRole("menuitem", { name: "From template" }).hover();
  await page.getByRole("menuitem", { name: "Traditional SMC" }).click();
  await expect(page).toHaveURL(/\/lab\/models\/traditional-smc-2\/rules$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Traditional SMC (2)");
});

test("archive a model and restore it", async ({ page }) => {
  await page.goto("/lab/models");
  await page.getByRole("button", { name: "SMC 2.0 actions" }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(page.getByRole("list", { name: "Active models" }).getByText("SMC 2.0")).toHaveCount(0);
  await page.getByRole("radio", { name: /Archived/ }).click();
  await page.getByRole("button", { name: "SMC 2.0 actions" }).click();
  await page.getByRole("menuitem", { name: "Restore" }).click();
  await page.getByRole("radio", { name: "Active" }).click();
  await expect(page.getByRole("list", { name: "Active models" }).getByText("SMC 2.0")).toBeVisible();
});

test("archiving a linked Mistakes tag warns and names the rules", async ({ page }) => {
  await page.goto("/lab/settings/tags");
  await page.getByRole("button", { name: "Archive no dxy confirmation" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText('Archive "no dxy confirmation"?');
  for (const model of ["SLQ", "Traditional SMC", "SMC 2.0"]) await expect(dialog.getByText(model, { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Keep the tag" }).click();
  await expect(dialog).toBeHidden();
});

test("Traditional SMC's Mistakes tag menu doesn't offer dual sweep violation", async ({ page }) => {
  await page.goto("/lab/models/traditional-smc/rules");
  await page.getByRole("button", { name: '"Limit order." actions' }).click();
  await page.getByRole("menuitem", { name: /^Mistakes tag/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("menuitemradio", { name: "market chased" })).toBeVisible();
  await expect(page.getByRole("menuitemradio", { name: "dual sweep violation" })).toHaveCount(0);
});

test("a rule's tag shows quietly on its row once set", async ({ page }) => {
  await page.goto("/lab/models/slq/rules");
  await page.getByRole("button", { name: '"Limit order." actions' }).click();
  await page.getByRole("menuitem", { name: /^Mistakes tag/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("menuitemradio", { name: "market chased" })).toBeVisible();
  await page.getByRole("menuitemradio", { name: "market chased" }).click();
  await expect(page.getByText("→ market chased")).toBeVisible();
});

test("a first visit adds the London/NY FX setup in one step", async ({ page }) => {
  await page.goto("/lab/models/empty");
  await page.getByRole("button", { name: "Add the London/NY FX setup" }).click();
  await expect(page).toHaveURL(/\/lab\/models\/slq-2\/rules$|\/lab\/models\/slq\/rules$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("SLQ");
});

test("an archived model can be deleted after a confirm", async ({ page }) => {
  await page.goto("/lab/models");
  await page.getByRole("button", { name: "SMC 2.0 actions" }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await page.getByRole("radio", { name: /Archived/ }).click();
  await page.getByRole("button", { name: "SMC 2.0 actions" }).click();
  await page.getByRole("menuitem", { name: /Delete/ }).click();
  const dialog = page.getByRole("dialog", { name: 'Delete "SMC 2.0"?' });
  await expect(dialog).toContainText("can't be undone");
  await dialog.getByRole("button", { name: "Delete the model" }).click();
  await expect(page.getByRole("list", { name: "Archived models" })).toHaveCount(0);
});

test("a tag edit saves and comes back with Undo", async ({ page }) => {
  await page.goto("/lab/settings/tags");
  const name = page.getByRole("textbox", { name: "Mistakes tag name" }).first();
  const before = await name.inputValue();
  await name.fill("renamed tag");
  await name.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: /Saving|All changes saved/ }).first()).toBeVisible();
  await page.getByRole("button", { name: /^Undo/ }).click();
  await expect(page.getByRole("textbox", { name: "Mistakes tag name" }).first()).toHaveValue(before);
});
