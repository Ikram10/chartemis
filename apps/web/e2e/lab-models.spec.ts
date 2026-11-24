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

test("Edit rubric opens the draft editor", async ({ page }) => {
  await open(page, "/lab/strategies/slq/rules");
  await page.getByRole("link", { name: "Edit rubric" }).click();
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
  await page.getByRole("button", { name: "Publish…" }).click();
  const dialog = page.getByRole("dialog", { name: "Publish Traditional SMC version 2" });
  await expect(dialog.getByText("Nothing has changed since the published version, so there is nothing to publish.")).toBeVisible();
  await dialog.getByLabel("Change note").fill("No change");
  await expect(dialog.getByRole("button", { name: "Publish version 2" })).toBeDisabled();
});

test("dual sweep can't be switched on for Traditional SMC", async ({ page }) => {
  await open(page, "/lab/strategies/traditional-smc/edit");
  const sweep = page.getByRole("switch", { name: "SLQ or SMC 2.0 taken after a dual sweep" });
  await expect(sweep).toBeDisabled();
  await expect(sweep).toHaveAccessibleDescription(/SLQ and SMC 2\.0 only/);
});

test("a blank criterion stops publishing and takes focus", async ({ page }) => {
  await open(page, "/lab/strategies/traditional-smc/edit");
  const star = page.getByRole("textbox", { name: "Star I — Context & Window" });
  await star.fill("");
  await page.getByRole("button", { name: "Publish…" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "before publishing" })).toContainText("Star I needs a criterion.");
  await expect(star).toBeFocused();
  await expect(star).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a checklist group and rule can be added, moved and removed by keyboard", async ({ page }) => {
  await open(page, "/lab/strategies/traditional-smc/edit");
  const checklist = page.getByRole("region", { name: "Checklist" });
  await checklist.getByRole("button", { name: "Add group" }).click();
  await checklist.getByRole("textbox", { name: "Group 1" }).fill("Entry");
  await checklist.getByRole("button", { name: "Add rule to Entry" }).click();
  await checklist.getByRole("textbox", { name: "Rule 1" }).fill("First");
  await checklist.getByRole("button", { name: "Add rule to Entry" }).click();
  await checklist.getByRole("textbox", { name: "Rule 2" }).fill("Second");
  await checklist.getByRole("button", { name: "Move rule 2 up" }).focus();
  await page.keyboard.press("Enter");
  await expect(checklist.getByRole("textbox", { name: "Rule 1" })).toHaveValue("Second");
  await checklist.getByRole("button", { name: "Remove rule 2, First" }).click();
  await expect(checklist.getByRole("textbox", { name: "Rule 2" })).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Unsaved changes." })).toBeVisible();
});

test("a version page is read only and links back to Versions", async ({ page }) => {
  await open(page, "/lab/strategies/slq/versions");
  await page.getByRole("link", { name: "Version 1" }).click();
  await expect(page.getByText("The first version, seeded from the rubric doc. Nothing to compare it with.")).toBeVisible();
  await open(page, "/lab/strategies/slq/versions/2");
  await expect(page.getByText("Version 2 · edited from version 1 (rubric v3.4)")).toBeVisible();
  await expect(page.getByText("Published versions are read only")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy for the docs" })).toBeEnabled();
  await expect(page.getByRole("textbox")).toHaveCount(0);
});
