import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/app-shell/trade/19-nov", "/lab/app-shell/trade/12-oct"] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

for (const theme of THEMES) {
  for (const path of ROUTES) {
    test(`axe: no accessibility violations on ${path} in ${theme}`, async ({ page }) => {
      await open(page, path, theme);
      const results = await new AxeBuilder({ page: await settled(page) }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test("confirm the imported opening stop on the trade page", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/17-nov");
  await settled(page);
  const confirm = page.getByRole("button", { name: "Confirm stop" });
  await confirm.click();
  await expect(page.getByText("Confirmed by you", { exact: true })).toBeVisible();
  await expect(confirm).toHaveCount(0);
});

test("real trade page: 2-fill trades default right pane to Screenshots & notes; Running P&L lives in its tab", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/19-nov");
  await expect(page.locator("[data-trade-net]")).toContainText("+1.95R");
  // On a wide screen the fills sit under the right pane, with each close's gross.
  const fills = page.locator("section[aria-labelledby=trade-fills]").filter({ visible: true });
  await expect(fills).toContainText("1.08425");
  await expect(fills).toContainText("+$2,000.00");
  // Decision D3 (P1-3): 2-fill trades default to Screenshots & notes; Running P&L is one click away.
  await expect(page.getByRole("region", { name: "Trade screenshots" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Trade note" })).toBeVisible();
  await page.getByRole("tab", { name: "Running P&L" }).click();
  await expect(page.getByRole("region", { name: "Running P&L" })).toContainText("close +1.95R");
  await expect(page.getByRole("link", { name: "Older trade" })).toHaveAttribute("href", "/lab/app-shell/trade/18-nov");
  await expect(page.getByRole("button", { name: "No newer trade" })).toBeDisabled();
  // The view-mode switch is in the header; privacy hides the money.
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(fills).not.toContainText("$2,000.00");
});

test("real trade page: MAE / MFE saves, and a Q6 break can't be saved", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/19-nov");
  await expect(page.getByRole("button", { name: "Add MAE and MFE" })).toBeVisible();
  await page.getByRole("button", { name: "Add MAE and MFE" }).click();
  const form = page.getByRole("form", { name: "MAE and MFE" });
  await form.getByLabel("MAE").fill("1.08460");
  await form.getByLabel("MFE").fill("1.08300");
  await form.getByLabel("MFE").blur();
  await expect(form).toContainText("MFE must be at or below the exit, 1.08225.");
  await expect(form.getByRole("button", { name: "Save" })).toBeDisabled();
  await form.getByLabel("MFE").fill("1.08190");
  await expect(form).toContainText("Saving ends Undo for the history.csv import.");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("section[aria-labelledby=trade-result]")).toContainText("1.08460 / 1.08190");
});

test("real trade page, no R: money with the No stop reason; the stored MAE / MFE is flagged", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/12-oct");
  const hero = page.locator("[data-trade-net]");
  await expect(hero).toContainText("$1,040.00");
  await expect(hero).toContainText("The stop equals the entry, so no R.");
  await expect(page.locator("section[aria-labelledby=trade-result]")).toContainText("Data quality");
  await page.getByRole("tab", { name: "Running P&L" }).click();
  await expect(page.getByRole("region", { name: "Running P&L" })).toContainText("Shown in money: no R without a usable stop.");
});

test("real trade page: below the wide breakpoint the fills are a tab", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await open(page, "/lab/app-shell/trade/19-nov");
  await page.getByRole("tab", { name: "Executions" }).click();
  await expect(page.getByRole("tabpanel", { name: "Executions" })).toContainText("1.08225");
});

test("4E-i / D3: Screenshots and Notes share the default right pane with Stats still in view", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/16-nov/notes");
  await expect(page.getByRole("region", { name: "Trade note" })).toContainText("Sample note");
  await expect(page.getByRole("region", { name: "Trade screenshots" })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Stats" })).toBeVisible();
  await page.getByRole("textbox", { name: "Trade note" }).click();
  await page.keyboard.type(" Typed.");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
});

test("4C-ii / C4: a graded trade's Strategy tab renders one unified GradeSummaryCard with inline hard rules", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/16-nov");
  await page.getByRole("tab", { name: "Strategy" }).click();
  const grade = page.locator("section[aria-labelledby=trade-rubric]");
  await expect(grade).toContainText("4/5 sections");
  await expect(grade).toContainText("Rule break");
  await expect(grade.getByRole("link", { name: "Grade again" })).toBeVisible();
  // Unified single Grade card: hard rules render inline with no separate #trade-sections or #trade-hard-rules cards.
  await expect(grade).toContainText("Missed");
  await expect(page.locator("section[aria-labelledby=trade-hard-rules]")).toHaveCount(0);
  await expect(page.locator("section[aria-labelledby=trade-sections]")).toHaveCount(0);

  await open(page, "/lab/app-shell/trade/19-nov");
  await page.getByRole("tab", { name: "Strategy" }).click();
  await expect(page.locator("section[aria-labelledby=trade-rubric]")).toContainText("Not graded yet");
  await expect(page.locator("section[aria-labelledby=trade-rubric]").getByRole("link", { name: "Grade", exact: true })).toBeVisible();
});

test("only full adherence earns the laurel text colour", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/12-nov/strategy");
  await expect(page.getByText("All rules kept", { exact: true })).toHaveClass(/text-laurel/);
  await open(page, "/lab/app-shell/trade/11-nov/strategy");
  await expect(page.getByText("Passed model", { exact: true })).toHaveClass(/text-muted-foreground/);
});

test("P1-4 / C4: Notebook trade note shows slim 1-row expandable Grade bar above the editor and Templates in folder nav", async ({ page }) => {
  await open(page, "/lab/app-shell/notebook/trade");
  await expect(page.getByRole("textbox", { name: "Trade note" })).toBeVisible();
  const showRules = page.getByText("Show rules");
  await expect(showRules).toBeVisible();
  await showRules.click();
  await expect(page.getByRole("link", { name: "Grade again" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Notebook folders" }).first().getByRole("link", { name: "Templates" })).toBeAttached();
});

test("remove a trade asks first, then offers Restore (audit P0-1)", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/19-nov");
  await page.getByRole("button", { name: "Remove this trade" }).click();
  await expect(page.getByRole("group", { name: "Remove this trade?" })).toBeVisible();
  // Focus moves to Cancel, the safe default; Escape steps back.
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Remove this trade" })).toBeFocused();
  await page.getByRole("button", { name: "Remove this trade" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Trade removed" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Restore" })).toBeFocused();
  // A removed trade offers no Grade or Insights.
  await expect(page.getByRole("link", { name: "Grade this trade" })).toHaveCount(0);
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("button", { name: "Remove this trade" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Grade this trade" })).toBeVisible();
});
