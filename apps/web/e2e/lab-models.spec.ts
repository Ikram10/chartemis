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
  "/lab/strategies/slq/edit",
  "/lab/strategies/slq/edit/publish",
  "/lab/strategies/traditional-smc/edit",
  "/lab/strategies/slq/versions/2",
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

test("Edit model opens the draft editor", async ({ page }) => {
  await open(page, "/lab/strategies/slq/rules");
  await page.getByRole("link", { name: "Edit model" }).click();
  await expect(page).toHaveURL(/\/lab\/strategies\/slq\/edit$/);
  await expect(page.getByRole("heading", { name: "Edit SLQ" })).toBeVisible();
  await expect(page.getByText("Draft · not used for grading")).toBeVisible();
});

test("the publish dialog shows the diff, and Publish needs a change note", async ({ page }) => {
  await open(page, "/lab/strategies/slq/edit/publish");
  const dialog = page.getByRole("dialog", { name: "Publish SLQ version 2" });
  await expect(dialog).toBeVisible();
  const changes = dialog.getByRole("list", { name: "Changes" });
  await expect(changes.getByRole("listitem")).toHaveCount(2);
  await expect(changes).toContainText("Star II — Liquidity & DXY");
  const publish = dialog.getByRole("button", { name: "Publish version 2" });
  await expect(publish).toBeDisabled();
  await dialog.getByLabel("Change note").fill("Sample note");
  await expect(publish).toBeEnabled();
  await publish.click();
  await expect(dialog.getByRole("status").filter({ hasText: "Lab preview" })).toBeVisible();
});

test("an unchanged draft can't be published", async ({ page }) => {
  await open(page, "/lab/strategies/traditional-smc/edit");
  await expect(page.getByText("No changes to publish yet.")).toBeVisible();
  const publish = page.getByRole("button", { name: "Publish…" });
  await expect(publish).toBeDisabled();
  await expect(publish).toHaveAccessibleDescription("No changes to publish yet.");
  await open(page, "/lab/strategies/traditional-smc/edit/publish");
  const dialog = page.getByRole("dialog", { name: "Publish Traditional SMC version 2" });
  await expect(dialog.getByText("Nothing has changed since the published version, so there is nothing to publish.")).toBeVisible();
  await dialog.getByLabel("Change note").fill("No change");
  await expect(dialog.getByRole("button", { name: "Publish version 2" })).toBeDisabled();
});

test("dual sweep is not available on Traditional SMC", async ({ page }) => {
  await open(page, "/lab/strategies/traditional-smc/edit");
  const fails = page.getByRole("region", { name: "Automatic fails" });
  await expect(fails.getByRole("switch")).toHaveCount(2);
  await expect(fails).toContainText("Not available for Traditional SMC: audit rubric §1 applies it to SLQ and SMC 2.0 only.");
});

test("a blank criterion stops publishing and takes focus", async ({ page }) => {
  await open(page, "/lab/strategies/traditional-smc/edit");
  const star = page.getByRole("textbox", { name: "Star I — Context & Window" });
  await star.fill("");
  await page.getByRole("textbox", { name: "Star II — Liquidity & DXY" }).fill("Edited.");
  await page.getByRole("button", { name: "Publish…" }).click();
  await expect(page.getByRole("group", { name: "One thing to fix before publishing" })).toContainText("Star I needs a criterion.");
  await expect(star).toBeFocused();
  await expect(star).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("checklist: add, move by keyboard with focus kept, remove with undo, group removal asks first", async ({ page }) => {
  await open(page, "/lab/strategies/traditional-smc/edit");
  const checklist = page.getByRole("region", { name: "Checklist" });
  await checklist.getByRole("button", { name: "Add group" }).click();
  await expect(checklist.getByRole("textbox", { name: "Group 1" })).toBeFocused();
  await page.keyboard.type("Entry");
  await checklist.getByRole("button", { name: "Add rule to Entry" }).click();
  await expect(checklist.getByRole("textbox", { name: "Rule 1" })).toBeFocused();
  await page.keyboard.type("First");
  await checklist.getByRole("button", { name: "Add rule to Entry" }).click();
  await expect(checklist.getByRole("textbox", { name: "Rule 2" })).toBeFocused();
  await page.keyboard.type("Second");
  await checklist.getByRole("button", { name: "Move rule 2, Second up" }).focus();
  await page.keyboard.press("Enter");
  await expect(checklist.getByRole("textbox", { name: "Rule 1" })).toHaveValue("Second");
  // At the top the up arrow is disabled, so focus moves to the down arrow of the same rule.
  await expect(checklist.getByRole("button", { name: "Move rule 1, Second down" })).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "Rule moved to position 1." })).toBeVisible();
  await checklist.getByRole("button", { name: "Remove rule 2, First" }).click();
  await expect(checklist.getByRole("textbox", { name: "Rule 2" })).toHaveCount(0);
  await expect(checklist.getByRole("textbox", { name: "Rule 1" })).toBeFocused();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(checklist.getByRole("textbox", { name: "Rule 2" })).toHaveValue("First");
  await checklist.getByRole("button", { name: "Remove group 1, Entry" }).click();
  const confirm = page.getByRole("dialog", { name: "Remove “Entry”?" });
  await expect(confirm).toContainText("Its 2 rules go with it.");
  await confirm.getByRole("button", { name: "Keep group" }).click();
  await expect(checklist.getByRole("textbox", { name: "Group 1" })).toHaveValue("Entry");
});

test("a reorder alone is an unsaved change; the publish dialog opens on the change note", async ({ page }) => {
  await open(page, "/lab/strategies/slq/edit");
  await expect(page.getByText("Unsaved changes")).toHaveCount(0);
  const checklist = page.getByRole("region", { name: "Checklist" });
  await checklist.getByRole("button", { name: /Move rule 2, .* up/ }).click();
  await page.getByRole("button", { name: "Save draft" }).click();
  await checklist.getByRole("button", { name: /Move rule 2, .* up/ }).click();
  await expect(page.getByText("Unsaved changes")).toBeVisible();
  await page.getByRole("button", { name: "Publish…" }).click();
  const dialog = page.getByRole("dialog", { name: "Publish SLQ version 2" });
  await expect(dialog.getByRole("textbox", { name: "Change note" })).toBeFocused();
});

test("a version page is read only, shows what it holds, and links back to Versions", async ({ page }) => {
  await open(page, "/lab/strategies/slq/versions");
  await page.getByRole("link", { name: "Version 1" }).click();
  await expect(page.getByText("The first version, seeded from the rubric doc. Nothing to compare it with.")).toBeVisible();
  await expect(page.getByText("Version 1 · rubric v3.4 · current")).toBeVisible();
  await expect(page.getByRole("region", { name: "Rubric" })).toContainText("Context & Window");
  await open(page, "/lab/strategies/slq/versions/2");
  await expect(page.getByText("Version 2 · edited from version 1 (rubric v3.4)")).toBeVisible();
  await expect(page.getByText("Sample · not published")).toBeVisible();
  await expect(page.getByRole("region", { name: "Changes" }).locator("ins")).toContainText("Sample edit for the lab, not a rule.");
  await expect(page.getByRole("region", { name: "Checklist" })).toContainText("Losers");
  await expect(page.getByRole("button", { name: "Copy for the docs" })).toBeEnabled();
  await expect(page.getByRole("textbox")).toHaveCount(0);
});

test("a direct load keeps checklist focus working: removing a saved rule focuses the next one", async ({ page }) => {
  await open(page, "/lab/strategies/slq/edit");
  const checklist = page.getByRole("region", { name: "Checklist" });
  await checklist.getByRole("button", { name: /Remove rule 1,/ }).click();
  await expect(checklist.getByRole("textbox", { name: "Rule 1" })).toBeFocused();
  // Removing the group drops the pending Undo, so it can't claim a restore.
  await checklist.getByRole("button", { name: "Remove group 1, Sample group" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove group" }).click();
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("a draft with a blank criterion can be saved, not published", async ({ page }) => {
  await open(page, "/lab/strategies/slq/edit");
  await page.getByRole("textbox", { name: "Star I — Context & Window" }).fill("");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Lab preview: nothing is saved." })).toBeVisible();
  await page.getByRole("button", { name: "Publish…" }).click();
  await expect(page.getByRole("group", { name: "One thing to fix before publishing" })).toBeVisible();
});

test("a blank rule title blocks saving, and the problem links to its field", async ({ page }) => {
  await open(page, "/lab/strategies/slq/edit");
  const checklist = page.getByRole("region", { name: "Checklist" });
  await checklist.getByRole("textbox", { name: "Rule 2" }).fill("");
  await page.getByRole("button", { name: "Save draft" }).click();
  const list = page.getByRole("group", { name: "One thing to fix before saving" });
  await expect(checklist.getByRole("textbox", { name: "Rule 2" })).toBeFocused();
  await page.getByRole("textbox", { name: "Star I — Context & Window" }).focus();
  await list.getByRole("button", { name: "Group 1, rule 2 needs a title." }).click();
  await expect(checklist.getByRole("textbox", { name: "Rule 2" })).toBeFocused();
});

test("each fail adds only its own Mistakes tag, shown as fixed text (Q108, Q109)", async ({ page }) => {
  await open(page, "/lab/strategies/traditional-smc/edit");
  const fails = page.getByRole("region", { name: "Automatic fails" });
  await expect(fails.getByRole("combobox")).toHaveCount(0);
  await expect(fails).toContainText("wrong trigger");
  await expect(fails).toContainText("no dxy confirmation");
  await expect(fails).not.toContainText("dual sweep violation");
});

test("a criterion stays on one line (Q107)", async ({ page }) => {
  await open(page, "/lab/strategies/traditional-smc/edit");
  const star = page.getByRole("textbox", { name: "Star IV — Execution & Risk" });
  await star.fill("first");
  await star.press("End");
  await star.press("Enter");
  await star.pressSequentially(" second");
  await expect(star).toHaveValue("first second");
});
